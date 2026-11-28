// Inspektor app server for Databricks Apps.
//
// Serves the built front end from dist/ and one endpoint:
//   POST /api/ask  { question, incident?, conversationId? }
//   → { text, sql?, table?: { cols, rows }, sources: string[], conversationId, next? }
// It forwards the question to a Genie space (Conversation API), waits for the answer and returns
// the text, the SQL Genie wrote and the result rows.
//
// No dependencies: Node's own http, fs and fetch.
//
// Environment (set by Databricks Apps and app.yaml):
//   DATABRICKS_APP_PORT                         port to listen on
//   DATABRICKS_HOST                             workspace host
//   DATABRICKS_CLIENT_ID, DATABRICKS_CLIENT_SECRET  the app's service principal
//   GENIE_SPACE_ID                              from the genie-space app resource
// Locally: DATABRICKS_TOKEN (a personal access token) can stand in for the service principal.

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.DATABRICKS_APP_PORT || process.env.PORT || 8000);
const HOST = (process.env.DATABRICKS_HOST || '').replace(/^(?!https?:\/\/)/, 'https://').replace(/\/$/, '');
const SPACE = process.env.GENIE_SPACE_ID;

// ---------------------------------------------------------------- auth

let cached = { token: '', until: 0 };

/** A bearer token for the workspace: the service principal's, or a local PAT. */
async function token() {
  if (process.env.DATABRICKS_TOKEN) return process.env.DATABRICKS_TOKEN;
  if (cached.token && Date.now() < cached.until) return cached.token;
  const id = process.env.DATABRICKS_CLIENT_ID;
  const secret = process.env.DATABRICKS_CLIENT_SECRET;
  if (!id || !secret) throw new Error('no credentials: DATABRICKS_CLIENT_ID/SECRET or DATABRICKS_TOKEN');
  const res = await fetch(`${HOST}/oidc/v1/token`, {
    method: 'POST',
    headers: {
      authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials&scope=all-apis',
  });
  if (!res.ok) throw new Error(`token request failed: ${res.status} ${await res.text()}`);
  const body = await res.json();
  cached = { token: body.access_token, until: Date.now() + (body.expires_in - 60) * 1000 };
  return cached.token;
}

async function api(method, route, body) {
  const res = await fetch(`${HOST}${route}`, {
    method,
    headers: { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${route} → ${res.status} ${await res.text()}`);
  return res.json();
}

// ---------------------------------------------------------------- Genie

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DONE = new Set(['COMPLETED', 'FAILED', 'CANCELLED', 'QUERY_RESULT_EXPIRED']);

async function askGenie({ question, incident, conversationId }) {
  if (!SPACE) throw new Error('GENIE_SPACE_ID is not set');
  const base = `/api/2.0/genie/spaces/${SPACE}`;
  // The incident open in the case file gives "this lot" or "this incident" a meaning.
  const content = incident && !conversationId ? `${question}\n\n(Context: the open incident is ${incident}.)` : question;

  let convId, msgId;
  if (conversationId) {
    const m = await api('POST', `${base}/conversations/${conversationId}/messages`, { content });
    convId = conversationId;
    msgId = m.id ?? m.message_id;
  } else {
    const s = await api('POST', `${base}/start-conversation`, { content });
    convId = s.conversation_id ?? s.conversation?.id;
    msgId = s.message_id ?? s.message?.id;
  }

  // Genie usually answers in 5–30 s. Poll every second, back off to 3 s, give up after 2 minutes.
  let msg;
  for (let i = 0, t0 = Date.now(); Date.now() - t0 < 120_000; i++) {
    msg = await api('GET', `${base}/conversations/${convId}/messages/${msgId}`);
    if (DONE.has(msg.status)) break;
    await sleep(Math.min(1000 + i * 250, 3000));
  }
  if (msg.status !== 'COMPLETED') {
    throw new Error(`Genie stopped with status ${msg.status}${msg.error ? `: ${JSON.stringify(msg.error)}` : ''}`);
  }

  const atts = msg.attachments ?? [];
  const textAtt = atts.find((a) => a.text?.content);
  const queryAtt = atts.find((a) => a.query?.query);
  const out = {
    text: textAtt?.text.content ?? queryAtt?.query.description ?? 'Genie returned no text.',
    sql: queryAtt?.query.query,
    sources: [],
    conversationId: convId,
    next: atts.flatMap((a) => a.suggested_questions?.questions ?? []).slice(0, 3),
  };

  if (queryAtt) {
    // the query's description is the plain-language answer when there is no separate text attachment
    if (textAtt && queryAtt.query.description) out.text = `${out.text}\n\n${queryAtt.query.description}`;
    out.sources = [...new Set((out.sql.match(/team_road2air\.\w+\.\w+|\b(?:gold|silver|app|erp|mes|crm|vision|iot)\.\w+/g) ?? []))];
    try {
      const id = queryAtt.attachment_id ?? queryAtt.id;
      const r = await api('GET', `${base}/conversations/${convId}/messages/${msgId}/attachments/${id}/query-result`);
      const sr = r.statement_response ?? r;
      const cols = (sr.manifest?.schema?.columns ?? []).map((c) => c.name);
      const rows = (sr.result?.data_array ?? []).slice(0, 50).map((row) =>
        row.map((v) => (v != null && v !== '' && !isNaN(Number(v)) ? Number(v) : v ?? '')),
      );
      if (cols.length) out.table = { cols, rows };
    } catch (err) {
      console.warn('query result not available:', err.message);
    }
  }
  return out;
}

// ---------------------------------------------------------------- HTTP

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.pdf': 'application/pdf', '.ico': 'image/x-icon',
};

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 64_000) throw new Error('request too large');
  }
  return JSON.parse(raw || '{}');
}

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x');
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT)) return send(res, 403, 'forbidden', 'text/plain');
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
  } catch {
    file = path.join(ROOT, 'index.html'); // single-page app: unknown paths get the app
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(data);
  } catch {
    send(res, 404, 'not found', 'text/plain');
  }
}

http
  .createServer(async (req, res) => {
    try {
      if (req.url === '/api/health') return send(res, 200, { ok: true, genie: Boolean(SPACE) });
      if (req.url === '/api/ask' && req.method === 'POST') {
        const body = await readJson(req);
        if (!body.question || typeof body.question !== 'string') return send(res, 400, { error: 'question is required' });
        const t0 = Date.now();
        const reply = await askGenie(body);
        console.log(`ask ${Date.now() - t0} ms: ${body.question.slice(0, 80)}`);
        return send(res, 200, reply);
      }
      if (req.url.startsWith('/api/')) return send(res, 404, { error: 'unknown endpoint' });
      return serveStatic(req, res);
    } catch (err) {
      console.error(err);
      return send(res, 502, { error: err.message });
    }
  })
  .listen(PORT, () => console.log(`Inspektor on :${PORT} · Genie space ${SPACE ?? '(not set)'}`));

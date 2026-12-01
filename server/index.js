// Inspektor app server for Databricks Apps.
//
// Serves the built front end from dist/ and three endpoints:
//   POST /api/ask  { question, incident?, conversationId? }
//   → { text, sql?, table?: { cols, rows }, sources: string[], conversationId, next? }
//     Forwards the question to a Genie space (Conversation API), waits for the answer and returns
//     the text, the SQL Genie wrote and the result rows.
//   POST /api/query  { name, params? }
//   → { name, sql, cols, rows, ms, catalog }
//     Runs one of the named queries in server/queries/ on the SQL warehouse (Statement Execution
//     API). Only those files can run: the browser names a query, it never sends SQL.
//   POST /api/approve  { incident, actions: [{ label, owner }] }
//   → { table, by, at, rows }
//     Writes one row per approved action to the approvals table, signed with the signed-in user.
//
// No dependencies: Node's own http, fs and fetch.
//
// Environment (set by Databricks Apps and app.yaml):
//   DATABRICKS_APP_PORT                         port to listen on
//   DATABRICKS_HOST                             workspace host
//   DATABRICKS_WORKSPACE_ID                     workspace id; the host serves several workspaces
//   DATABRICKS_CLIENT_ID, DATABRICKS_CLIENT_SECRET  the app's service principal
//   GENIE_SPACE_ID                              from the genie-space app resource
//   WAREHOUSE_ID                                SQL warehouse for /api/query and /api/approve
//   CATALOG                                     catalog the named queries run in (default team_road2air)
//   APPROVALS_TABLE                             where approvals are written (default app.approvals)
// When the app has user authorization switched on (scope dashboards.genie), Databricks sends the
// signed-in user's token with each request and Genie is asked as that user, so the answer is
// limited to what that person may read in Unity Catalog. Otherwise the service principal asks.
// Locally (see .env.example), one of these stands in for the service principal:
//   DATABRICKS_CONFIG_PROFILE                   a Databricks CLI profile you have logged in to
//   DATABRICKS_TOKEN                            a personal access token

import http from 'node:http';
import { execFile } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.DATABRICKS_APP_PORT || process.env.PORT || 8000);
const HOST = (process.env.DATABRICKS_HOST || '').replace(/^(?!https?:\/\/)/, 'https://').replace(/\/$/, '');
const ORG = process.env.DATABRICKS_WORKSPACE_ID;
const PROFILE = process.env.DATABRICKS_CONFIG_PROFILE;
const SPACE = process.env.GENIE_SPACE_ID;
const WAREHOUSE = process.env.WAREHOUSE_ID;
const CATALOG = process.env.CATALOG || 'team_road2air';
const APPROVALS = process.env.APPROVALS_TABLE || 'app.approvals';
const QUERIES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'queries');

// ---------------------------------------------------------------- auth

let cached = { token: '', until: 0 };

/** A bearer token for the workspace: a local PAT, the service principal's, or the CLI login's. */
async function token() {
  if (process.env.DATABRICKS_TOKEN) return process.env.DATABRICKS_TOKEN;
  if (cached.token && Date.now() < cached.until) return cached.token;
  const id = process.env.DATABRICKS_CLIENT_ID;
  const secret = process.env.DATABRICKS_CLIENT_SECRET;
  let body;
  if (id && secret) {
    const res = await fetch(`${HOST}/oidc/v1/token`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials&scope=all-apis',
    });
    if (!res.ok) throw new Error(`token request failed: ${res.status} ${await res.text()}`);
    body = await res.json();
  } else if (PROFILE) {
    // the CLI refreshes its own OAuth login; run `databricks auth login --profile <name>` if it has lapsed
    const { stdout } = await promisify(execFile)('databricks', ['auth', 'token', '--profile', PROFILE, '-o', 'json']);
    body = JSON.parse(stdout);
  } else {
    throw new Error('no credentials: DATABRICKS_CLIENT_ID/SECRET, DATABRICKS_CONFIG_PROFILE or DATABRICKS_TOKEN');
  }
  // The CLI hands out a token it may have had for a while: `expires_in` is then its full lifetime, not
  // what is left of it. `expiry` is the moment it stops working, so that is what to go by.
  const left = body.expiry ? Date.parse(body.expiry) - Date.now() : body.expires_in * 1000;
  cached = { token: body.access_token, until: Date.now() + left - 60_000 };
  return cached.token;
}

/** `as`: a token to call with instead of the app's own, such as the signed-in user's. */
async function api(method, route, body, as) {
  const call = async () =>
    fetch(`${HOST}${route}`, {
      method,
      headers: {
        authorization: `Bearer ${as || (await token())}`,
        'content-type': 'application/json',
        // picks the workspace when the host is shared by several (diggibyte.databricks.com is)
        ...(ORG ? { 'x-databricks-org-id': ORG } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  let res = await call();
  // the app's own token went stale before its time: fetch a new one and ask once more
  if ((res.status === 401 || res.status === 403) && !as && cached.token) {
    cached = { token: '', until: 0 };
    res = await call();
  }
  if (!res.ok) throw new Error(`${method} ${route} → ${res.status} ${await res.text()}`);
  return res.json();
}

// ---------------------------------------------------------------- Genie

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DONE = new Set(['COMPLETED', 'FAILED', 'CANCELLED', 'QUERY_RESULT_EXPIRED']);

async function askGenie({ question, incident, conversationId }, userToken) {
  if (!SPACE) throw new Error('GENIE_SPACE_ID is not set');
  const base = `/api/2.0/genie/spaces/${SPACE}`;
  const call = (method, route, body) => api(method, route, body, userToken);
  // The incident open in the case file gives "this lot" or "this incident" a meaning.
  const content = incident && !conversationId ? `${question}\n\n(Context: the open incident is ${incident}.)` : question;

  let convId, msgId;
  if (conversationId) {
    const m = await call('POST', `${base}/conversations/${conversationId}/messages`, { content });
    convId = conversationId;
    msgId = m.id ?? m.message_id;
  } else {
    const s = await call('POST', `${base}/start-conversation`, { content });
    convId = s.conversation_id ?? s.conversation?.id;
    msgId = s.message_id ?? s.message?.id;
  }

  // Genie usually answers in 5–30 s. Poll every second, back off to 3 s, give up after 2 minutes.
  let msg;
  for (let i = 0, t0 = Date.now(); Date.now() - t0 < 120_000; i++) {
    msg = await call('GET', `${base}/conversations/${convId}/messages/${msgId}`);
    if (DONE.has(msg.status)) break;
    await sleep(Math.min(1000 + i * 250, 3000));
  }
  if (msg.status !== 'COMPLETED') {
    throw new Error(`Genie stopped with status ${msg.status}${msg.error ? `: ${JSON.stringify(msg.error)}` : ''}`);
  }

  const atts = msg.attachments ?? [];
  const textAtt = atts.find((a) => a.text?.content);
  const queryAtt = atts.find((a) => a.query?.query);
  // The text attachment is the answer. Without one, the query's description (Genie's restatement
  // of the question) is the nearest thing. Genie marks figures with **bold**; the app shows plain text.
  const answer = textAtt?.text.content ?? queryAtt?.query.description ?? 'Genie returned no text.';
  const out = {
    text: answer.replace(/\*\*(.+?)\*\*/g, '$1'),
    sql: queryAtt?.query.query,
    sources: [],
    conversationId: convId,
    next: atts.flatMap((a) => a.suggested_questions?.questions ?? []).slice(0, 3),
  };

  if (queryAtt) {
    // Genie writes names as `catalog`.`schema`.`table`
    out.sources = [...new Set((out.sql.replace(/`/g, '').match(/team_road2air\.\w+\.\w+|\b(?:gold|silver|app|erp|mes|crm|vision|iot)\.\w+/g) ?? []))];
    try {
      const id = queryAtt.attachment_id ?? queryAtt.id;
      const r = await call('GET', `${base}/conversations/${convId}/messages/${msgId}/attachments/${id}/query-result`);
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

// ---------------------------------------------------------------- SQL warehouse

/**
 * Runs one statement on the warehouse and returns its columns and rows. `params` fill named
 * markers (:name) in the statement; only markers that appear in it are sent.
 */
async function runStatement(statement, params = {}, userToken) {
  if (!WAREHOUSE) throw new Error('WAREHOUSE_ID is not set');
  const parameters = Object.entries(params)
    .filter(([k]) => new RegExp(`:${k}\\b`).test(statement))
    .map(([name, value]) => ({ name, value: String(value), type: 'STRING' }));
  const body = { statement, warehouse_id: WAREHOUSE, catalog: CATALOG, wait_timeout: '30s', on_wait_timeout: 'CANCEL', format: 'JSON_ARRAY', disposition: 'INLINE', parameters };
  // the signed-in user first (needs the "sql" scope on the app), then the app's own identity
  let r;
  try {
    r = await api('POST', '/api/2.0/sql/statements', body, userToken);
  } catch (err) {
    if (!userToken) throw err;
    r = await api('POST', '/api/2.0/sql/statements', body);
  }
  const state = r.status?.state;
  if (state !== 'SUCCEEDED') throw new Error(`statement ${state ?? 'failed'}${r.status?.error?.message ? `: ${r.status.error.message}` : ''}`);
  const cols = (r.manifest?.schema?.columns ?? []).map((c) => c.name);
  const rows = (r.result?.data_array ?? []).slice(0, 200).map((row) => row.map((v) => (v != null && v !== '' && !isNaN(Number(v)) ? Number(v) : v ?? '')));
  return { cols, rows, statementId: r.statement_id };
}

/** A named query from server/queries/. Names are plain words, so no path can reach outside it. */
async function namedQuery(name) {
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error('unknown query');
  return readFile(path.join(QUERIES, `${name}.sql`), 'utf8').catch(() => {
    throw new Error(`unknown query ${name}`);
  });
}

let approvalsReady = false;

async function approve({ incident, actions }, user, userToken) {
  if (!incident || !Array.isArray(actions) || !actions.length) throw new Error('incident and actions are required');
  if (!approvalsReady) {
    const ddl = (await namedQuery('approvals_create')).replace('app.approvals', APPROVALS);
    await runStatement(ddl, {}, userToken);
    approvalsReady = true;
  }
  const list = actions.slice(0, 20);
  // app.approvals has no owner column, so the owner goes into the action text
  const values = list.map((_, i) => `(:incident, :a${i}, :by, current_timestamp())`).join(',\n  ');
  const params = { incident, by: user };
  list.forEach((a, i) => {
    const owner = String(a.owner ?? '').slice(0, 200);
    params[`a${i}`] = String(a.label ?? '').slice(0, 500) + (owner ? ` (owner: ${owner})` : '');
  });
  const sql = `INSERT INTO ${APPROVALS} (incident_id, action, approved_by, approved_at) VALUES\n  ${values}`;
  const r = await runStatement(sql, params, userToken);
  return { table: `${CATALOG}.${APPROVALS}`, by: user, at: new Date().toISOString(), rows: list.length, statementId: r.statementId, sql };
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
      if (req.url === '/api/health') return send(res, 200, { ok: true, genie: Boolean(SPACE), warehouse: Boolean(WAREHOUSE), catalog: CATALOG });
      if (req.url === '/api/query' && req.method === 'POST') {
        const body = await readJson(req);
        const sql = await namedQuery(String(body.name ?? ''));
        const t0 = Date.now();
        const r = await runStatement(sql, body.params ?? {}, req.headers['x-forwarded-access-token']);
        console.log(`query ${body.name} ${Date.now() - t0} ms, ${r.rows.length} rows`);
        return send(res, 200, { name: body.name, sql, cols: r.cols, rows: r.rows, ms: Date.now() - t0, catalog: CATALOG, statementId: r.statementId });
      }
      if (req.url === '/api/approve' && req.method === 'POST') {
        const body = await readJson(req);
        // Databricks Apps put the signed-in user here; locally there is nobody signed in
        const user = req.headers['x-forwarded-email'] || req.headers['x-forwarded-preferred-username'] || 'local developer';
        return send(res, 200, await approve(body, user, req.headers['x-forwarded-access-token']));
      }
      if (req.url === '/api/ask' && req.method === 'POST') {
        const body = await readJson(req);
        if (!body.question || typeof body.question !== 'string') return send(res, 400, { error: 'question is required' });
        const t0 = Date.now();
        // set by Databricks Apps when user authorization is on
        const userToken = req.headers['x-forwarded-access-token'];
        const reply = await askGenie(body, userToken);
        console.log(`ask ${Date.now() - t0} ms as ${userToken ? 'the user' : 'the app'}: ${body.question.slice(0, 80)}`);
        return send(res, 200, reply);
      }
      if (req.url.startsWith('/api/')) return send(res, 404, { error: 'unknown endpoint' });
      return serveStatic(req, res);
    } catch (err) {
      console.error(err);
      return send(res, 502, { error: err.message });
    }
  })
  .listen(PORT, () => console.log(`Inspektor on :${PORT} · ${HOST || '(no host)'}${ORG ? ` · workspace ${ORG}` : ''} · Genie space ${SPACE ?? '(not set)'}`));

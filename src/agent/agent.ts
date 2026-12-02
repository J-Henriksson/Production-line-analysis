// The detective agent: one interface, two backends.
//
//   offline  gives Genie's saved answer to a question that has one (saved.ts), and otherwise
//            answers a fixed set of question types from the in-browser simulation.
//   genie    POSTs the question to /api/ask. On Databricks, the app server forwards it to a Genie
//            space over the gold tables (Conversation API) and returns the answer, the SQL Genie
//            wrote and the result rows. See docs in databricks-mvp-plan.md §5.4 and §6.
//
// Genie is the default on a Databricks App URL (*.databricksapps.com); elsewhere, such as GitHub
// Pages, it is offline. ?agent=genie or ?agent=offline overrides either way. If the endpoint fails,
// the answer falls back to the simulation and says so. Genie's answer to the first suggested
// question is a saved one on either backend, shown after three seconds instead of Genie's 5 to 30.

import { offlineAnswer } from './offline';
import { savedAnswer, savedPause } from './saved';

export interface AgentTable {
  cols: string[];
  rows: (string | number)[][];
}

export interface AgentReply {
  text: string;
  /** The query that produced the figures, as Genie wrote and ran it. An answer from the simulation has none. */
  sql?: string;
  table?: AgentTable;
  /** Unity Catalog tables the answer is drawn from. */
  sources: string[];
  backend: Backend;
  /** Follow-up questions worth asking next. */
  next?: string[];
}

export type Backend = 'offline' | 'genie';

/** Optional context: the incident open in the case file, so "this lot" has a meaning. */
export interface AgentContext {
  incident?: string;
  conversationId?: string;
}

const wanted = (): Backend => {
  const flag = new URLSearchParams(location.search).get('agent');
  if (flag === 'genie' || flag === 'offline') return flag;
  return location.hostname.endsWith('.databricksapps.com') ? 'genie' : 'offline';
};

/** Genie keeps the thread, so a follow-up like "and per shift?" has the earlier question as context. */
let genieConversation: string | undefined;

export const agentBackend = wanted;

/** The simulation's answer. It carries the query a backend would run for it; none ran, so none is shown. */
function simulated(question: string, ctx: AgentContext): AgentReply {
  const { sql: _notRun, ...r } = offlineAnswer(question, ctx);
  return r;
}

export async function ask(question: string, ctx: AgentContext = {}): Promise<AgentReply> {
  const backend = wanted();
  // a question whose answer was saved from Genie (saved.ts) comes back after a fixed pause
  const saved = savedAnswer(question, backend === 'offline');
  if (saved) {
    await savedPause();
    return saved;
  }
  if (backend === 'genie') {
    try {
      return await askGenie(question, ctx);
    } catch (err) {
      const r = simulated(question, ctx);
      return { ...r, text: `${r.text}\n\n(Genie was not reachable, so this answer came from the offline stand-in: ${(err as Error).message})` };
    }
  }
  // a short pause so the offline answer feels like it went somewhere
  await new Promise((res) => setTimeout(res, 450 + Math.random() * 500));
  return simulated(question, ctx);
}

/**
 * Contract for the server endpoint, to be implemented in the Databricks App:
 *   POST /api/ask  { question, incident?, conversationId? }
 *   → { text, sql?, table?: { cols, rows }, sources: string[], conversationId }
 * The server calls Genie: POST /api/2.0/genie/spaces/{space_id}/start-conversation (or
 * .../conversations/{id}/messages), polls the message until COMPLETED, then fetches the
 * query result for the attachment.
 */
async function askGenie(question: string, ctx: AgentContext): Promise<AgentReply> {
  const res = await fetch('/api/ask', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question, incident: ctx.incident, conversationId: ctx.conversationId ?? genieConversation }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`/api/ask returned ${res.status}${err.error ? `: ${err.error}` : ''}`);
  }
  const body = await res.json();
  genieConversation = body.conversationId ?? genieConversation;
  return { text: body.text, sql: body.sql, table: body.table, sources: body.sources ?? [], backend: 'genie', next: body.next };
}

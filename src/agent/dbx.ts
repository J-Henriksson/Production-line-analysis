// The app's own queries on Databricks: the named SQL files in server/queries/, run on the SQL
// warehouse by the app server, and the approval log. Genie (agent.ts) answers free questions; these
// are the fixed checks behind the evidence, the defect rates behind the inspection plan, and the
// audit row behind an approval.
//
// The SQL text is bundled into the page at build time, so the query behind a claim can be shown
// anywhere. It only runs on the Databricks App, where /api/query exists.

import { agentBackend, ask, type AgentTable } from './agent';

const FILES = import.meta.glob('/server/queries/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Query name → SQL, e.g. QUERY_SQL.seal_lot_failures. */
export const QUERY_SQL: Record<string, string> = Object.fromEntries(
  Object.entries(FILES).map(([file, sql]) => [file.replace(/^.*\//, '').replace(/\.sql$/, ''), sql.trim()]),
);

/** True on the Databricks App (or with ?agent=genie): the server can reach the warehouse. */
export const onDatabricks = () => agentBackend() === 'genie';

export interface QueryResult {
  sql: string;
  table: AgentTable;
  /** Where the rows came from: a named query on the warehouse, or a query Genie wrote. */
  via: 'warehouse' | 'genie';
  ms: number;
  note?: string;
}

/** One thing Databricks did for the app: a statement on the warehouse, an AI function, a Genie answer, a row written. */
export interface DbxCall {
  at: number;
  kind: 'warehouse' | 'ai' | 'genie' | 'write';
  name: string;
  rows: number;
  ms: number;
}
/** The named queries whose work is done by AI functions rather than plain SQL. */
const AI_QUERIES = new Set(['feedback_read_one', 'feedback_reply_one']);
const calls: DbxCall[] = [];
const watchers = new Set<() => void>();
function note(c: DbxCall) {
  calls.push(c);
  watchers.forEach((fn) => fn());
}
/** Every call this visit, oldest first. */
export const dbxCalls = () => calls;
/** Hear about each call as it comes back. Returns the way to stop listening. */
export function onDbxCall(fn: () => void) {
  watchers.add(fn);
  return () => {
    watchers.delete(fn);
  };
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error ?? `${url} returned ${res.status}`);
  return out as T;
}

/** Runs a named query on the warehouse. `quiet` keeps a call made ahead of time out of the record of what was asked for. */
export async function runQuery(name: string, params: Record<string, string> = {}, quiet = false): Promise<QueryResult> {
  const t0 = performance.now();
  const r = await post<{ sql: string; cols: string[]; rows: (string | number)[][] }>('/api/query', { name, params });
  const ms = Math.round(performance.now() - t0);
  if (!quiet) note({ at: Date.now(), kind: AI_QUERIES.has(name) ? 'ai' : 'warehouse', name, rows: r.rows.length, ms });
  return { sql: r.sql, table: { cols: r.cols, rows: r.rows }, via: 'warehouse', ms };
}

/**
 * Checks one claim: the named query on the warehouse, and if that cannot run (the tables are named
 * differently, or the app may not use the warehouse), the same question put to Genie.
 */
export async function verify(query: string | undefined, question: string | undefined, incident?: string): Promise<QueryResult> {
  let reason = '';
  if (query) {
    try {
      return await runQuery(query);
    } catch (err) {
      reason = (err as Error).message;
    }
  }
  if (!question) throw new Error(reason || 'nothing to run');
  const t0 = performance.now();
  const r = await ask(question, { incident });
  if (r.backend !== 'genie' || !r.sql) throw new Error(reason || 'Genie did not return a query');
  note({ at: Date.now(), kind: 'genie', name: query ?? 'question', rows: r.table?.rows.length ?? 0, ms: Math.round(performance.now() - t0) });
  return {
    sql: r.sql,
    table: r.table ?? { cols: [], rows: [] },
    via: 'genie',
    ms: Math.round(performance.now() - t0),
    note: reason ? `The named query could not run (${reason}), so Genie wrote this one.` : undefined,
  };
}

export interface Approval {
  table: string;
  by: string;
  at: string;
  rows: number;
}

/** Writes the approved actions to the approvals table, signed by whoever is signed in. */
export async function approveRemote(incident: string, actions: { label: string; owner: string }[]) {
  const t0 = performance.now();
  const a = await post<Approval>('/api/approve', { incident, actions });
  note({ at: Date.now(), kind: 'write', name: 'approvals', rows: a.rows, ms: Math.round(performance.now() - t0) });
  return a;
}

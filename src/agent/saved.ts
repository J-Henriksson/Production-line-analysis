// Answers saved from Databricks, so the demo does not wait on a model.
//
// Genie takes 5 to 30 s to answer and ai_gen a few seconds to write a reply, and a demo slot has
// room for neither. So two things were taken from Databricks once and are shown again after a
// fixed pause: Genie's answer to the detective's first suggestion (asked through the app on
// 2026-12-02), and a reply to every mail in the inbox (written by the prompt in
// server/queries/feedback_reply_one.sql, kept in data/replies.snapshot.json).
//
// Only the Databricks side uses them. Any other question, and any mail typed in, still goes to
// Databricks as before.

import replies from '../data/replies.snapshot.json';
import type { AgentReply } from './agent';

/** How long a saved answer keeps the page waiting, ms. */
export const SAVED_PAUSE = 3000;
export const savedPause = () => new Promise<void>((r) => setTimeout(r, SAVED_PAUSE));

/** A question as asked, whatever its capitals and punctuation. */
const key = (q: string) => q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Each is what /api/ask returned: Genie's text without its bold marks, the query it wrote, the
// rows that came back, the tables named in the query, and the questions it suggested next.
const ANSWERS: Record<string, Omit<AgentReply, 'backend'>> = {
  [key('Which part of the line has the most faults?')]: {
    text: 'The part of the line with the most faults is pump at station E4 (Final Visual Inspection), with 487 failed test results. In the visible result, station E4 (Final Visual Inspection) is the highest-fault point on the line.',
    sql: `WITH \`station_faults\` AS (
  SELECT
    \`t\`.\`station_id\`,
    \`s\`.\`name\` AS \`station_name\`,
    \`s\`.\`part\`,
    COUNT(*) AS \`fault_count\`
  FROM \`team_road2air\`.\`mes\`.\`test_results\` AS \`t\`
  INNER JOIN \`team_road2air\`.\`app\`.\`stations\` AS \`s\`
    ON \`t\`.\`station_id\` = \`s\`.\`station_id\`
  WHERE \`t\`.\`result\` IS NOT NULL
    AND \`t\`.\`result\` ILIKE '%fail%'
    AND \`t\`.\`station_id\` IS NOT NULL
    AND \`s\`.\`station_id\` IS NOT NULL
    AND \`s\`.\`name\` IS NOT NULL
    AND \`s\`.\`part\` IS NOT NULL
  GROUP BY \`t\`.\`station_id\`, \`s\`.\`name\`, \`s\`.\`part\`
), \`ranked\` AS (
  SELECT
    \`part\`,
    \`station_id\`,
    \`station_name\`,
    \`fault_count\`,
    RANK() OVER (ORDER BY \`fault_count\` DESC) AS \`rnk\`
  FROM \`station_faults\`
)
SELECT
  \`part\`,
  \`station_id\`,
  \`station_name\`,
  \`fault_count\`
FROM \`ranked\`
WHERE \`rnk\` <= 1`,
    table: { cols: ['part', 'station_id', 'station_name', 'fault_count'], rows: [['pump', 'E4', 'Final Visual Inspection', 487]] },
    sources: ['team_road2air.mes.test_results', 'team_road2air.app.stations'],
    next: ['Which station has the highest number of faults?', 'What is the fault rate per part in the production line?', 'How do fault counts vary by station over the last month?'],
  },
};

/** Genie's saved answer to a question, if it is one of the few kept. */
export function savedAnswer(question: string): AgentReply | null {
  const a = ANSWERS[key(question)];
  return a ? { ...a, backend: 'genie' } : null;
}

/** The saved reply to a mail in the inbox, by the mail's id. A mail typed in has none. */
export const savedReply = (mailId: string): string | null => (replies as Record<string, string>)[mailId] ?? null;

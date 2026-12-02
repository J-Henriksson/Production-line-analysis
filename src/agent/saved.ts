// Answers saved from Databricks, shown again after a fixed pause instead of waiting on a model.
//
// Genie takes 5 to 30 s to answer and ai_gen a few seconds to write a reply. Three things were
// taken from Databricks once, on 2026-12-02: Genie's answers to the detective's suggested
// questions and to the questions it offered under each (data/genie.snapshot.json), a reply to
// every mail in the inbox (data/replies.snapshot.json), and a translation and a reply for each
// example mail of the New mail form (data/example-replies.snapshot.json). The replies were
// written by server/queries/feedback_reply_one.sql.
//
// Genie's answer to the first suggestion and the inbox replies are used wherever the page runs.
// The rest are used off Databricks only: on Databricks any other question goes to Genie, and a
// new mail is read and answered as it is sent.

import examples from '../data/example-replies.snapshot.json';
import answers from '../data/genie.snapshot.json';
import replies from '../data/replies.snapshot.json';
import type { AgentReply } from './agent';

/** How long a saved answer keeps the page waiting, ms. */
export const SAVED_PAUSE = 3000;
export const savedPause = () => new Promise<void>((r) => setTimeout(r, SAVED_PAUSE));

/** A question as asked, whatever its capitals and punctuation. */
const key = (q: string) => q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Each is what /api/ask returned for the question: Genie's text without its bold marks, the query
// it wrote, the rows that came back, the tables named in the query, and the questions it offered next.
interface Saved extends Omit<AgentReply, 'backend'> {
  question: string;
}
const ANSWERS = new Map((answers as unknown as Saved[]).map((a) => [key(a.question), a]));
/** The one question answered from its saved copy on Databricks as well. Every other one goes to Genie there. */
const ALWAYS = key('Which part of the line has the most faults?');

/**
 * Genie's saved answer to a question, if there is one to use. On Databricks that is the first
 * suggestion alone. Off it, every answer kept is used, and the questions offered under an answer
 * are the ones that have a saved answer themselves.
 */
export function savedAnswer(question: string, offline: boolean): AgentReply | null {
  const k = key(question);
  const a = ANSWERS.get(k);
  if (!a || (!offline && k !== ALWAYS)) return null;
  const { question: _asked, ...reply } = a;
  return { ...reply, next: offline ? reply.next?.filter((q) => ANSWERS.has(key(q))) : reply.next, backend: 'genie' };
}

/** The saved reply to a mail in the inbox, by the mail's id. A mail typed in has none. */
export const savedReply = (mailId: string): string | null => (replies as Record<string, string>)[mailId] ?? null;

/** What Databricks made of one of the example mails, if the text is one of them unchanged. */
export function savedExample(text: string): { english: string; reply: string } | null {
  const e = (examples as { mail: string; english: string; reply: string }[]).find((x) => x.mail.trim() === text.trim());
  return e ? { english: e.english, reply: e.reply } : null;
}

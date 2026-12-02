// Reading customer feedback: the whole list, and one new mail while you watch.
//
// On the Databricks App (or with ?agent=genie and the app server running) both go to the SQL
// warehouse: the list is server/queries/feedback_to_line.sql, and a new mail is read by
// feedback_read_one.sql (ai_classify: language and process step) and feedback_reply_one.sql
// (ai_gen: English, and a draft reply in the customer's language). The two run side by side, so
// the station shows as soon as it is known and the reply follows. A mail already in the inbox has
// a reply saved from the same query (saved.ts), shown after three seconds.
//
// Elsewhere the list is the saved copy, with the same saved replies, and a new mail is read by a
// few keyword rules that stand in for the model. The example mails have a saved translation and
// reply as well; any other mail typed in there gets one fixed reply.

import { fromRows, snapshotFeedback, type FeedbackSet } from '../data/feedback';
import { onDatabricks, runQuery } from './dbx';
import { SAVED_PAUSE, savedExample, savedPause, savedReply } from './saved';

let cache: FeedbackSet | null = null;
let reading: Promise<FeedbackSet> | null = null;

/** What has been read so far in this visit, if anything. */
export const cachedFeedback = () => cache ?? (onDatabricks() ? null : (cache = snapshotFeedback()));

/** The list, from the warehouse. One reading per visit unless `again` asks for a fresh one. `ahead`: read before anyone asked. */
export function loadFeedback(again = false, ahead = false): Promise<FeedbackSet> {
  if (!onDatabricks()) return Promise.resolve((cache ??= snapshotFeedback()));
  if (cache?.source === 'databricks' && !again) return Promise.resolve(cache);
  return (reading ??= runQuery('feedback_to_line', {}, ahead)
    .then((r) => (cache = fromRows(r.table, 'databricks', r.ms)))
    .finally(() => {
      reading = null;
    }));
}

/**
 * Read ahead, so the Customers tab opens with the list already there. The first call to an AI
 * function after a quiet spell takes three times as long as the rest, so one throwaway mail is
 * read as well: the first real one then comes back at the usual pace.
 */
export function prefetchFeedback() {
  if (!onDatabricks()) return;
  void loadFeedback(false, true)
    .then(() => Promise.all([runQuery('feedback_read_one', { mail: 'The pump is noisy.' }, true), runQuery('feedback_reply_one', { mail: 'The pump is noisy.' }, true)]))
    .catch(() => {});
}

export interface MailStep {
  language: string;
  step: string;
  ms: number;
  via: 'databricks' | 'stand-in';
  /** Why the stand-in answered, when Databricks was asked first. */
  note?: string;
}
export interface MailReply {
  english: string;
  reply: string;
  ms: number;
  /** False when there is neither Databricks nor a saved reply for this mail, and the reply is the fixed one. */
  written: boolean;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cell = (r: { table: { cols: string[]; rows: (string | number)[][] } }, name: string) => String(r.table.rows[0]?.[r.table.cols.indexOf(name)] ?? '').trim();

/** The language of a mail and the step of the line it points at. */
export async function readMail(text: string): Promise<MailStep> {
  if (onDatabricks()) {
    try {
      const r = await runQuery('feedback_read_one', { mail: text });
      return { language: cell(r, 'language'), step: cell(r, 'process_step').toLowerCase(), ms: r.ms, via: 'databricks' };
    } catch (err) {
      return { ...standIn(text), ms: 0, via: 'stand-in', note: (err as Error).message };
    }
  }
  await pause(700);
  return { ...standIn(text), ms: 700, via: 'stand-in' };
}

/**
 * The mail in English and a draft reply in the customer's language. A mail from the inbox (`id`)
 * gets the reply Databricks wrote for it earlier (saved.ts), after a fixed pause. One typed in is
 * written while you watch on Databricks; elsewhere an example mail gets its saved translation and
 * reply, and any other text the fixed reply.
 */
export async function draftReply(text: string, id?: string): Promise<MailReply> {
  const saved = id ? savedReply(id) : null;
  if (saved) {
    await savedPause();
    return { english: text, reply: saved, ms: SAVED_PAUSE, written: true };
  }
  if (onDatabricks()) {
    try {
      const r = await runQuery('feedback_reply_one', { mail: text });
      return { english: cell(r, 'english'), reply: cell(r, 'reply'), ms: r.ms, written: true };
    } catch {
      /* fall through to the fixed reply */
    }
  } else {
    const example = savedExample(text);
    if (example) {
      await savedPause();
      return { ...example, ms: SAVED_PAUSE, written: true };
    }
    await pause(1300);
  }
  return { english: text, reply: 'Thank you for getting in touch. We are checking this pump against its production records, and a service engineer will contact you within one working day.', ms: 0, written: false };
}

// ---------------------------------------------------------------------------
// Off Databricks: keyword rules in place of ai_classify
// ---------------------------------------------------------------------------

const RULES: [RegExp, string][] = [
  [/tätning|tetning|tætning|dichtung|tiiviste|seal|läck|lekk|læk|leak|undicht|vuot/i, 'shaft seal pressing'],
  [/vibr|tärin|unwucht|imbalance|obalans|shak|rattl|zitter|brumm/i, 'rotor balancing'],
  [/lager|bearing|laaker|leje/i, 'bearing pressing'],
  [/kartong|carton|karton|kasse|pall|transport|deliver|lever|geliefert/i, 'packing and transport'],
  [/lack|lakk|coating|rost|rust|maali/i, 'powder coating'],
  [/bult|bolt|schraube|pult|torque/i, 'fastener torque'],
  [/flöde|flow|förder|virtaus|pumphjul|impeller|laufrad/i, 'impeller mounting'],
  [/koppling|coupling|kupplung|align|i linje|flucht/i, 'motor coupling and shaft alignment'],
  [/E-\d+|styrenhet|steuerung|controller|display|startar inte|not restart|not start|läuft nicht an/i, 'controller and electrical test'],
  [/typskylt|typeskilt|nameplate|typenschild|manual|bruksanvisning|käyttöohje|label/i, 'labelling and documentation'],
  [/lindning|winding|wicklung|isolation|insulation|överhett|overheat|überhitz/i, 'stator winding'],
  [/pumphus|housing|gehäuse|tool mark/i, 'housing machining'],
];
const LANGS: [RegExp, string][] = [
  [/\b(und|nicht|die|der|das|ist|wurde)\b|ß/i, 'German'],
  [/\b(ja|ei|ovat|pumppu|olemme)\b|ää|yö/i, 'Finnish'],
  [/\b(ikke|og)\b.*\b(af|efter|blev|har ligget)\b|\b(af|blev)\b.*\b(ikke|og)\b/i, 'Danish'],
  [/\b(ikke|og|etter)\b|ø|æ/i, 'Norwegian'],
  [/\b(och|inte|är|vid|efter)\b|å|ä|ö/i, 'Swedish'],
];

function standIn(text: string) {
  return {
    language: LANGS.find(([re]) => re.test(text))?.[1] ?? 'English',
    step: RULES.find(([re]) => re.test(text))?.[1] ?? 'bearing pressing',
  };
}

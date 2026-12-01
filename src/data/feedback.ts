// Customer feedback, and the step of the line each piece points at.
//
// On Databricks every customer mail is read by SQL AI functions as it arrives
// (server/pipeline/feedback_read.sql): ai_gen puts the text in English, ai_classify picks the
// process step it points at from the list below, and ai_gen says in a sentence what the customers
// pointing at a step report. This file ties that step to a station on the plant model and to what
// could change there. Each mail is about one pump; the page query adds that pump's product and
// ship date from the plant's own records.
//
// feedback.snapshot.json is a saved copy of that result, for where the warehouse is out of reach.

import { STATION_BY_ID } from './plant';
import snapshot from './feedback.snapshot.json';

export interface Step {
  /** The words ai_classify chooses between. The same list is spelled out in the SQL. */
  label: string;
  station: string;
  /** Where to start when customers point here. */
  improve: string;
}

export const STEPS: Step[] = [
  { label: 'shaft seal pressing', station: 'D2', improve: 'A seal can be inside its incoming tolerance and still too soft to hold. Tighten the hardness limit at Seal & O-ring QC, and keep a camera on the press to see how each seal seats.' },
  { label: 'bearing pressing', station: 'D1', improve: 'Log the press force of every bearing and hold the pump when the curve leaves its band.' },
  { label: 'impeller mounting', station: 'D3', improve: 'Check impeller offset and key seating on every pump before the motor is coupled to it.' },
  { label: 'motor coupling and shaft alignment', station: 'D4', improve: 'Verify alignment and shims on every pump before the fasteners are torqued.' },
  { label: 'fastener torque', station: 'D5', improve: 'Record torque and angle for each fastener and stop the pump on the first one under torque.' },
  { label: 'rotor balancing', station: 'B9', improve: 'Tighten the residual-imbalance limit, and balance at the speed customers run the pump at.' },
  { label: 'housing machining', station: 'B3', improve: 'Measure the sealing faces on every housing instead of a sample.' },
  { label: 'powder coating', station: 'C2', improve: 'Check coat thickness and cure on every rack before it leaves the oven.' },
  { label: 'stator winding', station: 'G1', improve: 'Test the insulation of every stator before impregnation.' },
  { label: 'controller and electrical test', station: 'G4', improve: 'Add a power-cycle step to the motor test, so a controller fault shows before the pump ships.' },
  { label: 'labelling and documentation', station: 'F1', improve: 'Read every nameplate back against the order before the pump is packed.' },
  { label: 'packing and transport', station: 'F2', improve: 'Photograph each packed carton and check it against the packing standard.' },
];
const STEP_BY_LABEL = Object.fromEntries(STEPS.map((s) => [s.label, s])) as Record<string, Step | undefined>;
export const stepOf = (label: string) => STEP_BY_LABEL[label.trim().toLowerCase()];
/** The station a step is, when the plant model has one for it. */
export const stationOfStep = (label: string) => {
  const s = stepOf(label);
  return s && STATION_BY_ID[s.station] ? s.station : null;
};

export interface Feedback {
  id: string;
  /** A customer's mail, one that opened a support case (then `id` is the case's number), or one read while you watch. */
  source: 'support case' | 'mail' | 'new';
  /** When it came in, ms since the epoch. */
  at: number;
  lang: string;
  channel?: string;
  customer?: string;
  /** The person who wrote it. */
  sender?: string;
  subject?: string;
  text: string;
  /** The text in English. The same as `text` when it was written in English. */
  en: string;
  /** The process step it points at, in ai_classify's words. Empty while it is still being read. */
  step: string;
  station: string | null;
  /** SEK the case cost in warranty. */
  cost: number;
  serial?: string;
  /** What that pump is and when it left the plant (ms since the epoch), from the production and shipping records. */
  product?: string;
  shipped?: number;
  /** The shaft-seal lot built into that pump, and who supplied it (from the genealogy tables). */
  lot?: string;
  supplier?: string;
  /** For a mail read while you watch: the drafted reply (undefined until it is written), how long the reading took, and who did it. */
  reply?: string;
  ms?: number;
  via?: 'databricks' | 'stand-in';
}

export interface FeedbackSet {
  items: Feedback[];
  /** What the customers pointing at each step report, in one sentence. Keyed by step. */
  say: Record<string, string>;
  source: 'snapshot' | 'databricks';
  /** When Databricks AI read them, and how long the page's own query took. */
  readAt?: number;
  ms?: number;
}

interface Rows {
  cols: string[];
  rows: (string | number | null)[][];
}

const str = (v: unknown) => (v == null ? '' : String(v));

/** The rows of server/queries/feedback_to_line.sql as the page uses them. */
export function fromRows(table: Rows, source: FeedbackSet['source'], ms?: number): FeedbackSet {
  const at = (name: string) => table.cols.indexOf(name);
  const c = {
    id: at('case_id'), source: at('source'), opened: at('opened_at'), channel: at('channel'), customer: at('customer'), sender: at('sender'), lang: at('language'),
    subject: at('subject'), text: at('description'), en: at('english'), step: at('process_step'), say: at('customers_say'), cost: at('warranty_cost_sek'),
    serial: at('serial'), product: at('product'), shipped: at('shipped_at'), lot: at('seal_lot'), supplier: at('seal_supplier'), readAt: at('read_at'),
  };
  if (c.id < 0 || c.text < 0 || c.step < 0) throw new Error('the query did not return case_id, description and process_step');
  const say: Record<string, string> = {};
  let readAt = 0;
  const items = table.rows.map((row): Feedback => {
    const step = str(row[c.step]).trim().toLowerCase();
    if (c.say >= 0 && row[c.say] && !say[step]) say[step] = str(row[c.say]).trim();
    if (c.readAt >= 0) readAt = Math.max(readAt, Date.parse(str(row[c.readAt])) || 0);
    const text = str(row[c.text]);
    return {
      id: str(row[c.id]),
      source: str(row[c.source]) === 'mail' ? 'mail' : 'support case',
      at: Date.parse(str(row[c.opened])) || Date.now(),
      lang: str(row[c.lang]).toUpperCase(),
      channel: str(row[c.channel]) || undefined,
      customer: str(row[c.customer]) || undefined,
      sender: str(row[c.sender]) || undefined,
      subject: str(row[c.subject]) || undefined,
      text,
      en: str(row[c.en]) || text,
      step,
      station: stationOfStep(step),
      cost: Number(row[c.cost]) || 0,
      serial: str(row[c.serial]) || undefined,
      product: str(row[c.product]) || undefined,
      shipped: Date.parse(str(row[c.shipped])) || undefined,
      lot: str(row[c.lot]) || undefined,
      supplier: str(row[c.supplier]) || undefined,
    };
  });
  return { items, say, source, ms, readAt: readAt || undefined };
}

/** The saved copy of what Databricks AI read. */
export const snapshotFeedback = () => fromRows(snapshot as Rows, 'snapshot');

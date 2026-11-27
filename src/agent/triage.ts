// Ticket triage for the support agent: does this ticket match a known issue, is this unit
// affected, what is the cheapest fix, and a reply in the customer's own language.
//
// Offline stand-in: rules over the support cases and the seal incident. On Databricks this is
// `ai_classify` / `ai_extract` over crm.support_cases joined to the genealogy tables, and
// `ai_query` for the reply (see TRIAGE_SQL).

import { SUPPORT_CASES } from '../data/scenarios';

export type Ticket = (typeof SUPPORT_CASES)[number];

/** Incoming hardness of the SUP-114 seal lots found in field units (erp.supplier_lots). */
const LOT_HARDNESS: Record<string, number> = { 'SL-2265': 68.4, 'SL-2278': 68.6, 'SL-2291': 68.0 };

export interface Triage {
  match: { code: string; title: string; confidence: number } | null;
  /** One line per hop of the trace from ticket to cause. */
  trace: string[];
  affected: boolean | null;
  remedy: { label: string; cost: number; instead: string; insteadCost: number } | null;
  reply: string;
  replyLang: string;
  resolveIn: string;
  note?: string;
}

const LANG_NAME: Record<string, string> = { SV: 'Swedish', NO: 'Norwegian', DA: 'Danish', EN: 'English' };

const SEAL_REPLY: Record<string, (serial: string) => string> = {
  SV: (s) =>
    `Hej! Tack för att ni hörde av er. Pumpen med serienummer ${s} har en axeltätning från en leverans som vi har identifierat som orsak till läckaget. Vi skickar ett nytt tätningskit utan kostnad i dag, med en steg-för-steg-guide för bytet (cirka 20 minuter). Vill ni hellre att en tekniker gör bytet bokar vi in ett besök. Vi ber om ursäkt för besväret.`,
  NO: (s) =>
    `Hei! Takk for at dere tok kontakt. Pumpen med serienummer ${s} har en akseltetning fra en leveranse vi har identifisert som årsaken til lekkasjen. Vi sender et nytt tetningssett kostnadsfritt i dag, med en trinnvis veiledning for byttet (ca. 20 minutter). Ønsker dere heller at en tekniker gjør byttet, avtaler vi et besøk. Vi beklager ulempen.`,
  DA: (s) =>
    `Hej! Tak fordi I kontaktede os. Pumpen med serienummer ${s} har en akseltætning fra en leverance, som vi har identificeret som årsag til lækagen. Vi sender et nyt tætningssæt gratis i dag med en trin-for-trin-vejledning til udskiftningen (ca. 20 minutter). Foretrækker I, at en tekniker udfører udskiftningen, aftaler vi et besøg. Vi beklager ulejligheden.`,
  EN: (s) =>
    `Hello, and thank you for getting in touch. The pump with serial number ${s} has a shaft seal from a delivery we have identified as the cause of the leak. We are sending a replacement seal kit free of charge today, with a step-by-step guide for the swap (about 20 minutes). If you would rather have a technician do it, we will book a visit. We apologise for the inconvenience.`,
};

/** `incidentOpen`: the seal incident is open, so matching tickets attach to it. */
export function triage(t: Ticket, incidentOpen: boolean): Triage {
  if (t.symptom === 'shaft_seal_leak' && t.linked) {
    const hard = LOT_HARDNESS[t.lot];
    const trace = [
      `Ticket text → symptom shaft_seal_leak, serial ${t.serial}`,
      `Serial → batch B-${t.serial.slice(-6, -2)} → seal lot ${t.lot}`,
      `Lot ${t.lot} → supplier SUP-114, ${hard ?? '—'} Shore A at incoming QC`,
    ];
    return {
      match: incidentOpen
        ? { code: 'INC-2291', title: 'Shaft-seal seating anomaly, SUP-114 seal lots', confidence: 0.94 }
        : null,
      trace,
      affected: true,
      remedy: { label: 'Seal kit and self-service guide', cost: 450, instead: 'technician visit', insteadCost: 1800 },
      reply: (SEAL_REPLY[t.lang] ?? SEAL_REPLY.EN)(t.serial),
      replyLang: LANG_NAME[t.lang] ?? 'English',
      resolveIn: 'about 2 min',
      note: incidentOpen
        ? undefined
        : 'No open incident yet, but this is one of several leakage cases on SUP-114 seal lots in 21 days. Flagged to Quality.',
    };
  }
  // no known issue: say so, and route it the usual way
  return {
    match: null,
    trace: [`Ticket text → symptom ${t.symptom}${t.serial ? `, serial ${t.serial}` : ''}`, 'No open incident or recurring pattern matches this symptom'],
    affected: null,
    remedy: null,
    reply: `Hello, and thank you for getting in touch. We have logged your case for pump ${t.serial} and a service engineer will contact you within one working day.`,
    replyLang: 'English',
    resolveIn: 'standard queue',
  };
}

export const TRIAGE_SQL = `SELECT s.case_id,
       ai_classify(s.text, ARRAY('shaft_seal_leak','startup_noise','controller_fault','other')) AS symptom,
       ai_extract(s.text, ARRAY('serial_number'))                                         AS fields,
       c.supplier_lot, i.incident_id,
       ai_query('databricks-claude-sonnet',
         concat('Write a short reply in the language of this ticket. Known issue: ', i.summary,
                '. Remedy: seal kit with guide. Ticket: ', s.text))                       AS draft_reply
FROM inspektor.crm.support_cases s
LEFT JOIN inspektor.mes.unit_components c ON c.serial = s.serial AND c.component = 'shaft_seal'
LEFT JOIN inspektor.gold.incident_lots i   ON i.lot = c.supplier_lot AND i.status = 'open'`;

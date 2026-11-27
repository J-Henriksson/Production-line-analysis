// Offline stand-in for the Genie-backed detective. It recognises a handful of question types,
// answers them from the live simulation and shows the SQL the Databricks version would run
// against the gold tables. Anything it does not recognise gets an honest "not yet".

import { CHAIN, DOWNSTREAM, HALL_BY_ID, STATIONS, STATION_BY_ID, type StationDef } from '../data/plant';
import { SCENARIO_BY_ID, SUPPORT_CASES } from '../data/scenarios';
import { sek } from '../sim/money';
import { activeIncidents, lostToday, savedToday, useSim } from '../sim/store';
import type { AgentContext, AgentReply } from './agent';

type Intent = {
  id: string;
  test: RegExp;
  run: (q: string, ctx: AgentContext) => Omit<AgentReply, 'backend'>;
};

const pct = (v: number) => `${(v * 100).toFixed(1)} %`;
const sname = (d: StationDef) => `${d.name} (${d.id})`;

/** A station named in the question, by id (D2), code (S3) or name ("seal press"). */
function stationIn(q: string): StationDef | null {
  const lq = q.toLowerCase();
  for (const d of STATIONS) if (lq.includes(d.name.toLowerCase())) return d;
  for (const d of STATIONS) {
    const re = new RegExp(`\\b(${d.id}|${d.code.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')})\\b`, 'i');
    if (re.test(q)) return d;
  }
  return null;
}

/** The incident in view: the one from the case file, else the most recent open one. */
function focusIncident(ctx: AgentContext) {
  if (ctx.incident && SCENARIO_BY_ID[ctx.incident]) return SCENARIO_BY_ID[ctx.incident];
  const open = activeIncidents(useSim.getState().incidents);
  return open.length ? open[open.length - 1].sc : null;
}

const INTENTS: Intent[] = [
  {
    id: 'most-faults',
    test: /(most|highest|worst|top).*(fault|defect|fail|scrap|reject)|(fault|defect|fail).*(most|highest|where)/i,
    run: () => {
      const st = useSim.getState().st;
      const rows = STATIONS.filter((d) => !d.machineOnly)
        .map((d) => ({ d, defects: Math.round(st[d.id].defects), inspected: Math.round(st[d.id].inspected), rate: Math.max(0, 1 - st[d.id].conf) }))
        .sort((a, b) => b.rate - a.rate)
        .slice(0, 5);
      const top = rows[0];
      const open = activeIncidents(useSim.getState().incidents);
      const cause = open.find((o) => o.sc.origin !== top.d.id && DOWNSTREAM[o.sc.origin]?.has(top.d.id));
      const isSource = open.find((o) => o.sc.origin === top.d.id);
      let text = `${sname(top.d)} has the highest defect rate right now: about ${pct(top.rate)} of parts, against ${pct(1 - top.d.baseline)} normally.`;
      if (cause) {
        const o = STATION_BY_ID[cause.sc.origin];
        text += ` But that is where they are found, not where they start. Incident ${cause.sc.code} traces these failures upstream to ${sname(o)}: ${cause.sc.rootCause.title}. Fixing ${o.code} removes most of the failures at ${top.d.code}.`;
      } else if (isSource) {
        const found = rows.filter((r) => r.d.id !== top.d.id && DOWNSTREAM[top.d.id]?.has(r.d.id) && r.d.gate);
        text += ` This is where the flaw starts: incident ${isSource.sc.code}, ${isSource.sc.rootCause.title}.`;
        if (found.length) text += ` ${found.map((r) => sname(r.d)).join(' and ')} also ${found.length > 1 ? 'rank' : 'ranks'} high, but only because ${found.length > 1 ? 'they test' : 'it tests'} parts made here.`;
      } else if (top.d.gate) {
        text += ` ${top.d.code} is an inspection gate, so a high count here means it is catching flaws made upstream. That is the gate doing its job, not a fault of its own.`;
      }
      return {
        text,
        sql: `SELECT station_id, station_name,
       avg(defect) FILTER (WHERE minute >= current_timestamp() - INTERVAL 15 MINUTES) AS rate_now,
       baseline_defect_rate,
       sum(defect) AS defects_today, count(*) AS inspected_today
FROM inspektor.silver.station_quality_1m
JOIN inspektor.app.stations USING (station_id)
WHERE minute >= date_trunc('day', current_timestamp())
GROUP BY ALL
ORDER BY rate_now DESC
LIMIT 5`,
        table: { cols: ['station', 'rate now', 'normal', 'defects today'], rows: rows.map((r) => [`${r.d.code} · ${r.d.name}`, pct(r.rate), pct(1 - r.d.baseline), r.defects]) },
        sources: ['silver.station_quality_1m', 'gold.suspect_scores'],
        next: ['What is the root cause?', 'Which machine is in the worst condition?'],
      };
    },
  },
  {
    id: 'machine-health',
    test: /(machine|health|condition|maintenance|wear|oee|vibration|breakdown)/i,
    run: () => {
      const st = useSim.getState().st;
      const rows = [...STATIONS].sort((a, b) => st[a.id].health - st[b.id].health).slice(0, 5);
      const w = rows[0];
      const r = st[w.id];
      const text =
        r.health < 0.86
          ? `${sname(w)} is in the worst condition: health ${pct(r.health)} against a normal of ${pct(w.health)}${r.mcomp ? `, driven by ${r.mcomp.replace(/_/g, ' ')}` : ''}. ${DOWNSTREAM[w.id].size} stations sit downstream of it, so check whether their product readings are following.`
          : `No machine is out of its normal band. The lowest is ${sname(w)} at ${pct(r.health)}, which is within normal variation.`;
      return {
        text,
        sql: `SELECT machine_id, health_index, worst_component, normal_health
FROM inspektor.silver.machine_health_1m
WHERE minute = (SELECT max(minute) FROM inspektor.silver.machine_health_1m)
ORDER BY health_index ASC
LIMIT 5`,
        table: { cols: ['machine', 'health', 'normal', 'component'], rows: rows.map((d) => [`${d.code} · ${d.name}`, pct(st[d.id].health), pct(d.health), st[d.id].mcomp ?? '—']) },
        sources: ['silver.machine_health_1m', 'iot.machine_telemetry'],
        next: ['Which part of the line has the most faults?'],
      };
    },
  },
  {
    id: 'tickets',
    test: /(ticket|complaint|support|case|recurring|leak|symptom)/i,
    run: () => {
      const by = new Map<string, { n: number; langs: Set<string>; linked: number }>();
      for (const c of SUPPORT_CASES) {
        const e = by.get(c.symptom) ?? { n: 0, langs: new Set(), linked: 0 };
        e.n++;
        e.langs.add(c.lang);
        if (c.linked) e.linked++;
        by.set(c.symptom, e);
      }
      const rows = [...by.entries()].sort((a, b) => b[1].n - a[1].n);
      const [sym, top] = rows[0];
      return {
        text: `The recurring issue is ${sym.replace(/_/g, ' ')}: ${top.n} of the ${SUPPORT_CASES.length} latest cases, in ${[...top.langs].join(', ')}. ${top.linked} of them carry a serial number that traces to a SUP-114 seal lot. That is well above its usual rate of about one a week.`,
        sql: `SELECT symptom, count(*) AS cases,
       collect_set(language) AS languages,
       count_if(supplier_lot IS NOT NULL) AS traced_to_lot
FROM inspektor.silver.support_cases_en   -- tickets read with ai_extract
WHERE created >= current_date() - INTERVAL 21 DAYS
GROUP BY symptom ORDER BY cases DESC`,
        table: { cols: ['symptom', 'cases', 'languages', 'traced to lot'], rows: rows.map(([s, e]) => [s, e.n, [...e.langs].join(' '), e.linked]) },
        sources: ['crm.support_cases', 'silver.support_cases_en', 'gold.symptom_trend'],
        next: ['Which customers received pumps with this lot?', 'What is the root cause?'],
      };
    },
  },
  {
    id: 'customers',
    test: /(customer|shipped|field|who (got|received|has)|recall)/i,
    run: (_q, ctx) => {
      const sc = focusIncident(ctx);
      if (!sc || sc.impact.field === 0) {
        return {
          text: 'No open incident has reached the field right now, so there is no customer exposure to report.',
          sources: ['erp.units_shipped'],
          next: ['Which part of the line has the most faults?'],
        };
      }
      const groups = CHAIN.filter((c) => c.side === 'out');
      const share = [0.41, 0.27, 0.22, 0.1];
      const rows = groups.map((g, i) => [g.name, Math.round(sc.impact.field * share[i]), sek(Math.round(sc.impact.field * share[i]) * 1800)]);
      return {
        text: `${sc.impact.field.toLocaleString('en')} pumps linked to ${sc.code} are in the field, across ${groups.length} customer groups. Water utilities hold the most. If every one needed a service visit, that would be SEK ${sek(sc.impact.field * 1800)}; a targeted notice to the affected serials avoids most of it.`,
        sql: `SELECT s.customer_group, count(*) AS pumps, count(*) * 1800 AS field_cost_sek
FROM inspektor.erp.units_shipped s
JOIN inspektor.mes.unit_components c USING (serial)
WHERE c.supplier_lot IN (SELECT lot FROM inspektor.gold.suspect_scores
                         WHERE incident_id = '${sc.code}' AND lift > 2)
GROUP BY ALL ORDER BY pumps DESC`,
        table: { cols: ['customer group', 'pumps', 'field cost SEK'], rows },
        sources: ['erp.units_shipped', 'mes.unit_components', 'gold.suspect_scores'],
        next: ['What is the root cause?', 'How much is at risk?'],
      };
    },
  },
  {
    id: 'money',
    test: /(money|cost|sek|lost|saved|risk|exposure|worth|kr)/i,
    run: () => {
      const s = useSim.getState();
      const lost = lostToday(s.st);
      const saved = savedToday(s.st, s.avoided);
      const open = activeIncidents(s.incidents);
      const exposure = open.reduce((a, o) => a + o.sc.impact.exposure, 0);
      return {
        text: `Today the plant has lost SEK ${sek(lost)} to scrap, rework and slow running, and quality control has saved SEK ${sek(saved)} by catching flaws before more work was built on them.${open.length ? ` ${open.length} open incident${open.length > 1 ? 's carry' : ' carries'} SEK ${sek(exposure)} of exposure if left alone.` : ' No incident is open.'}`,
        sql: `SELECT sum(lost_sek) AS lost_today, sum(saved_sek) AS saved_today,
       (SELECT sum(exposure_sek) FROM inspektor.gold.exposure_by_stage
         WHERE incident_status = 'open') AS open_exposure
FROM inspektor.gold.station_money_today`,
        table: { cols: ['lost today', 'saved today', 'open exposure'], rows: [[`SEK ${sek(lost)}`, `SEK ${sek(saved)}`, `SEK ${sek(exposure)}`]] },
        sources: ['gold.exposure_by_stage', 'gold.station_money_today'],
        next: ['Which part of the line has the most faults?'],
      };
    },
  },
  {
    id: 'predict',
    test: /(predict|forecast|next|going to|will .*(fail|breach)|soon|ahead)/i,
    run: () => {
      const st = useSim.getState().st;
      const rows = STATIONS.filter((d) => st[d.id].forecast != null).sort((a, b) => (st[a.id].forecast ?? 0) - (st[b.id].forecast ?? 0));
      if (!rows.length) {
        return {
          text: 'No station is trending toward its alert threshold. Every forecast for the next 30 minutes stays above it.',
          sql: FORECAST_SQL,
          sources: ['gold.station_forecast'],
        };
      }
      const d = rows[0];
      return {
        text: `${sname(d)} is forecast to cross the alert threshold in about ${Math.round(st[d.id].forecast!)} minutes (confidence now ${st[d.id].conf.toFixed(2)}). ${DOWNSTREAM[d.id].size} stations downstream would be exposed.`,
        sql: FORECAST_SQL,
        table: { cols: ['station', 'confidence now', 'breach in'], rows: rows.slice(0, 5).map((x) => [`${x.code} · ${x.name}`, st[x.id].conf.toFixed(2), `${Math.round(st[x.id].forecast!)} min`]) },
        sources: ['gold.station_forecast', 'silver.station_quality_1m'],
      };
    },
  },
  {
    id: 'root-cause',
    test: /(why|cause|root|reason|explain|what happened|lot|supplier)/i,
    run: (_q, ctx) => {
      const sc = focusIncident(ctx);
      if (!sc) {
        return {
          text: 'There is no open incident to explain right now. Every station is within its normal band. Start a scenario to see the detective work through one.',
          sources: ['gold.incident_evidence'],
          next: ['Which part of the line has the most faults?'],
        };
      }
      return {
        text: `${sc.rootCause.title} (${Math.round(sc.rootCause.confidence * 100)} % likely). ${sc.rootCause.summary}`,
        sql: `SELECT suspect, units, fail_rate, baseline_rate, lift
FROM inspektor.gold.suspect_scores
WHERE incident_id = '${sc.code}'
ORDER BY lift DESC`,
        table: { cols: ['suspect', 'likelihood', 'why'], rows: sc.suspects.map((s) => [s.label, `${Math.round(s.p * 100)} %`, s.detail]) },
        sources: [...new Set(sc.evidence.map((e) => e.source))],
        next: ['Which customers received pumps with this lot?', 'How much is at risk?'],
      };
    },
  },
];

const FORECAST_SQL = `SELECT station_id, min(minute) AS first_breach
FROM inspektor.gold.station_forecast        -- ai_forecast(), refreshed every 5 min
WHERE conf_forecast < :threshold
GROUP BY station_id ORDER BY first_breach`;

/** Questions about one named station: its readings and what it feeds. */
function stationAnswer(d: StationDef): Omit<AgentReply, 'backend'> {
  const r = useSim.getState().st[d.id];
  const down = DOWNSTREAM[d.id];
  const halls = new Set([...down].map((id) => STATION_BY_ID[id]?.hall).filter(Boolean));
  const product = d.machineOnly ? 'It has no camera of its own; it supplies other machines.' : `Product confidence is ${r.conf.toFixed(2)} (normal ${d.baseline.toFixed(2)}), ${r.status === 'ok' ? 'within its band' : r.status === 'warn' ? 'close to the threshold' : 'below the threshold'}.`;
  return {
    text: `${sname(d)} in ${HALL_BY_ID[d.hall].name}. ${product} Machine health is ${pct(r.health)}. A flaw starting here can reach ${down.size} stations in ${halls.size} halls.`,
    sql: `SELECT q.conf, q.top_class, m.health_index, m.worst_component,
       (SELECT count(*) FROM inspektor.app.station_reach WHERE from_id = '${d.id}') AS reach
FROM inspektor.silver.station_quality_1m q
JOIN inspektor.silver.machine_health_1m m ON m.machine_id = q.station_id AND m.minute = q.minute
WHERE q.station_id = '${d.id}'
ORDER BY q.minute DESC LIMIT 1`,
    sources: ['silver.station_quality_1m', 'silver.machine_health_1m', 'app.station_reach'],
  };
}

export function offlineAnswer(q: string, ctx: AgentContext): AgentReply {
  for (const it of INTENTS) if (it.test.test(q)) return { ...it.run(q, ctx), backend: 'offline' };
  const d = stationIn(q);
  if (d) return { ...stationAnswer(d), backend: 'offline' };
  return {
    text: "The offline stand-in can't answer that yet. Once the detective is connected to Genie, it will write and run a query over the gold tables for any question like this. For now, try asking about faults, machine health, the root cause, customers, tickets, money, forecasts or a named station.",
    sources: [],
    backend: 'offline',
    next: SUGGESTIONS.slice(0, 3),
  };
}

export const SUGGESTIONS = [
  'Which part of the line has the most faults?',
  'What is the root cause?',
  'Which machine is in the worst condition?',
  'Which customers received pumps with this lot?',
  'What are customers complaining about?',
  'What will breach next?',
  'How much is at risk?',
];

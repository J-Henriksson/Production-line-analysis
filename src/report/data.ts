// What the report says: one frozen reading of the plant, taken when the report is made.

import { CAMS, HALLS, ORG, STATIONS, STATION_BY_ID, stationsOf, type HallId } from '../data/plant';
import { SCENARIO_BY_ID, type Scenario } from '../data/scenarios';
import { DRIFT, atRisk, plantReach, stepStates, type StepState } from '../sim/ripple';
import {
  SAVED_BEFORE_TODAY, TICK, components, hallSummary, lostToday, plantMin, plantOEE, savedToday, useSim,
  type AlertItem, type IncidentRT, type NodeState,
} from '../sim/store';
import { CAP, fitSpan, story, tape, tapeLen } from '../sim/tape';
import { thrOf, usePolicy } from '../sim/policy';

function limits() {
  const p = usePolicy.getState();
  const ts = STATIONS.filter((d) => !d.machineOnly && p.plan[d.id]?.method !== 'none').map((d) => thrOf(d.id, p));
  return { lo: Math.min(...ts), hi: Math.max(...ts), offset: p.offset };
}

export interface ReportIncident {
  sc: Scenario;
  inc: IncidentRT;
  open: boolean;
  states: StepState[];
  atRisk: number;
  openedAt: number; // wall clock, ms
  closedAt: number | null;
}

export interface ReportHall {
  id: HallId;
  name: string;
  short: string;
  lead: string;
  machines: number;
  off: number;
  qi: number | null; // halls without cameras have none
  health: number;
  oee: number;
  lost: number;
  state: NodeState;
}

export interface ReportMachine {
  id: string;
  name: string;
  code: string;
  hall: HallId;
  conf: number | null;
  baseline: number;
  health: number;
  normalHealth: number;
  state: string;
  tone: 'bad' | 'warn';
  note: string;
}

export interface ReportData {
  org: typeof ORG;
  at: number; // wall clock, ms
  no: string;
  /** The range of alert limits across inspected stations, and the plant-wide shift. */
  threshold: { lo: number; hi: number; offset: number };
  qi: number;
  qiNormal: number;
  fpy: number;
  oee: number;
  health: number;
  units: number;
  cameras: number;
  machineCount: number;
  risk: number;
  exposure: number;
  lost: number;
  savedToday: number;
  savedYear: number;
  avoided: number;
  hit: number;
  exposed: number;
  hallsHit: number; // halls with at least one machine off its normal
  halls: ReportHall[];
  machines: ReportMachine[];
  exposedNames: string[]; // downstream of a breach, not yet reached
  incidents: ReportIncident[];
  events: AlertItem[];
  chart: {
    minutes: number; // plant minutes the chart covers
    pqi: number[];
    sek: number[];
    halls: Record<HallId, number[]>;
    stops: { n: number; x: number; state: StepState; hall: HallId | null }[]; // x is 0–1 across the chart
  };
}

const N = 220; // points across the chart

/** One series from the tape, resampled to N points over the last `span` sim seconds. NaN where the tape has nothing. */
function resample(ser: Float32Array, span: number, peak: boolean) {
  const len = tapeLen();
  const read = (age: number) => ser[(tape.count - 1 - age) % CAP];
  const out: number[] = [];
  let prev = Math.round(span / TICK) + 1; // the age just before this point's bucket
  for (let i = 0; i < N; i++) {
    const age = Math.round(((N - 1 - i) / (N - 1)) * (span / TICK));
    let v = NaN;
    // everything recorded since the previous point, so a short spike is not stepped over
    for (let a = Math.max(age, prev - 1); a >= age; a--) {
      if (a >= len) continue;
      const x = read(a);
      v = Number.isNaN(v) ? x : peak ? Math.max(v, x) : x;
    }
    out.push(v);
    prev = age;
  }
  return out;
}

export function snapshot(): ReportData {
  const s = useSim.getState();
  const at = s.clock0 + s.t * 1000;
  const d = new Date(at);
  const p2 = (n: number) => String(n).padStart(2, '0');

  const incidents: ReportIncident[] = Object.values(s.incidents)
    .map((inc) => {
      const sc = SCENARIO_BY_ID[inc.id];
      const states = stepStates(sc, inc, s.st, s.support);
      const open = inc.resolvedAt == null;
      return {
        sc,
        inc,
        open,
        states,
        atRisk: open ? atRisk(sc, states) : 0,
        openedAt: s.clock0 + inc.start * 1000,
        closedAt: inc.resolvedAt == null ? null : s.clock0 + inc.resolvedAt * 1000,
      };
    })
    .sort((a, b) => Number(b.open) - Number(a.open) || b.sc.impact.exposure - a.sc.impact.exposure);
  const open = incidents.filter((i) => i.open);
  const reach = plantReach(s.st, open);
  const m = plantOEE(s.st);
  const qi = s.plantHist[s.plantHist.length - 1];

  const halls: ReportHall[] = HALLS.map((h) => {
    const list = stationsOf(h.id);
    const sum = hallSummary(h.id, s.st);
    return {
      id: h.id,
      name: h.name,
      short: h.short,
      lead: h.lead,
      machines: list.length,
      off: list.filter((x) => {
        const r = s.st[x.id];
        return r.status !== 'ok' || r.mstatus !== 'ok' || r.effect > DRIFT || r.meff > DRIFT;
      }).length,
      qi: list.some((x) => !x.machineOnly) ? sum.qi : null,
      health: sum.health,
      oee: sum.oee,
      lost: sum.lost,
      state: sum.state,
    };
  });

  // machines someone should look at, worst first
  const machines: (ReportMachine & { rank: number })[] = [];
  const exposedNames: string[] = [];
  for (const def of STATIONS) {
    const r = s.st[def.id];
    const comp = r.mcomp ? components(def, r).find((c) => c.key === r.mcomp) : null;
    let state = '';
    let tone: ReportMachine['tone'] = 'warn';
    let rank = 0;
    let note = '';
    if (r.status === 'alert') {
      state = 'Below threshold';
      tone = 'bad';
      rank = 6;
      note = `${(def.baseline - r.conf).toFixed(2)} under its normal`;
    } else if (r.mstatus === 'fault') {
      state = 'Machine fault';
      tone = 'bad';
      rank = 5;
      note = comp ? comp.name : 'Condition index falling';
    } else if (r.forecast != null) {
      state = 'Breach predicted';
      tone = 'warn';
      rank = 4;
      note = `Crosses ${thrOf(def.id).toFixed(2)} in about ${r.forecast} min`;
    } else if (r.status === 'warn') {
      state = 'Degrading';
      tone = 'warn';
      rank = 3;
      note = 'Inside the warning band';
    } else if (r.mstatus === 'warn') {
      state = 'Machine degrading';
      tone = 'warn';
      rank = 3;
      note = comp ? comp.name : 'Condition index falling';
    } else if (r.effect > DRIFT || r.meff > DRIFT) {
      state = 'Drifting';
      tone = 'warn';
      rank = 2;
      note = 'Off its normal, inside limits';
    } else if (r.risk) {
      // downstream of a breach but not reached: named in one line, not given a row each
      exposedNames.push(def.name);
      continue;
    } else continue;
    machines.push({
      id: def.id, name: def.name, code: def.code, hall: def.hall,
      conf: def.machineOnly ? null : r.conf, baseline: def.baseline, health: r.health, normalHealth: def.health,
      state, tone, note, rank,
    });
  }
  machines.sort((a, b) => b.rank - a.rank || a.id.localeCompare(b.id));

  // the chart: the same window the Ripple page shows
  const st = story(s);
  const span = Math.min(fitSpan(s, st), (tapeLen() - 1) * TICK);
  const hallSeries = Object.fromEntries(HALLS.map((h) => [h.id, resample(tape.hall[h.id], span, true)])) as Record<HallId, number[]>;
  const stops: ReportData['chart']['stops'] = [];
  const first = open[0] ?? incidents[0];
  if (first) {
    first.sc.steps.forEach((step, i) => {
      const r = s.st[step.node];
      const t = step.node === 'SUP' ? first.inc.start : r ? r.hitAt : null;
      if (t == null) return;
      const x = 1 - (s.t - t) / span;
      if (x < 0 || x > 1) return;
      stops.push({ n: i + 1, x, state: first.states[i], hall: STATION_BY_ID[step.node]?.hall ?? null });
    });
  }

  return {
    org: ORG,
    at,
    no: `QR-${String(d.getFullYear()).slice(2)}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}`,
    threshold: limits(),
    qi,
    qiNormal: CAMS.reduce((a, c) => a + c.baseline, 0) / CAMS.length,
    fpy: Math.min(99.4, 91.5 + (qi * 100 - 90) * 0.55),
    oee: m.oee,
    health: m.health,
    units: s.units,
    cameras: CAMS.length,
    machineCount: STATIONS.length,
    risk: open.reduce((a, i) => a + i.atRisk, 0),
    exposure: open.reduce((a, i) => a + i.sc.impact.exposure, 0),
    lost: lostToday(s.st),
    savedToday: savedToday(s.st, s.avoided),
    savedYear: SAVED_BEFORE_TODAY + savedToday(s.st, s.avoided),
    avoided: s.avoided,
    hit: reach.hit,
    exposed: reach.exposed,
    hallsHit: halls.filter((h) => h.off > 0).length,
    halls,
    machines: machines.slice(0, 16),
    exposedNames,
    incidents,
    events: s.alerts.slice(0, 9),
    chart: { minutes: plantMin(span), pqi: resample(tape.pqi, span, false), sek: resample(tape.sek, span, true), halls: hallSeries, stops },
  };
}

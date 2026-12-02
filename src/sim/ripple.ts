// Ripple: how one flaw travels through the plant.
// Turns a scenario's causal steps into live state, map geometry and reach figures,
// and ranks the open faults by what fixing each one saves.

import {
  DOWNSTREAM, FIELD_COST, FLOWS, HALLS, LINKS, SERVICES, STATIONS, STATION_BY_ID, flowPoints, hallOfNode, linkPoints, worldPos,
  type HallId, type Pt,
} from '../data/plant';
import type { RippleStep, Scenario } from '../data/scenarios';
import { M_FAULT, M_WARN, WARN_BAND, activeIncidents, effectFor, type IncidentRT, type StationRT } from './store';
import { thrOf } from './policy';

/** cause = where it started · breach = below threshold · degrading = inside the warning band
 *  drift = measurably off but within limits · exposed = will be reached · pending = not reached */
export type StepState = 'cause' | 'breach' | 'degrading' | 'drift' | 'exposed' | 'pending' | 'cleared';

export const STEP_LABEL: Record<StepState, string> = {
  cause: 'Cause',
  breach: 'Breach',
  degrading: 'Degrading',
  drift: 'Drifting',
  exposed: 'Suspect pumps coming',
  pending: 'Not reached',
  cleared: 'Cleared',
};

/**
 * What a route stop says about itself: a station that passed the parts says so, instead of "drifting".
 * `past`: the flaw went by here without this station's inspection picking it up (wentPast below).
 */
export function stepLabel(step: RippleStep, s: StepState, past = false): string {
  if (step.cause) return 'Cause';
  if (past) return step.passed ?? 'Not seen here';
  if (step.passed && (s === 'drift' || s === 'degrading')) return step.passed;
  if (step.earlier && s === 'breach') return 'Complaints';
  return STEP_LABEL[s];
}

/** The state class for a stop: "passed" for a check that let the parts through. */
export const stepClass = (step: RippleStep, s: StepState, past = false) => (past || (step.passed && (s === 'drift' || s === 'degrading')) ? 'passed' : s);

/** A machine on the route that shows nothing while machines further along it have been reached: the flaw went past it unseen. */
export const wentPast = (sc: Scenario, states: StepState[], i: number) =>
  STATION_BY_ID[sc.steps[i].node] != null &&
  (states[i] === 'pending' || states[i] === 'exposed') &&
  states.some((s, j) => j > i && STATION_BY_ID[sc.steps[j].node] != null && isHit(s));

export const isHit = (s: StepState) => s === 'cause' || s === 'breach' || s === 'degrading' || s === 'drift';

/** A station counts as measurably off once a flaw has moved it this far. */
export const DRIFT = 0.015;

export function stepStates(sc: Scenario, inc: IncidentRT | undefined, st: Record<string, StationRT>, support: number): StepState[] {
  const resolved = inc?.resolvedAt != null;
  const out: StepState[] = [];
  for (const step of sc.steps) {
    const r = st[step.node];
    let s: StepState;
    if (!inc) s = 'pending';
    else if (r) {
      if (r.status === 'alert' || r.mstatus === 'fault') s = 'breach';
      else if (r.status === 'warn' || r.mstatus === 'warn') s = 'degrading';
      else if (r.effect > DRIFT || r.meff > DRIFT) s = 'drift';
      else if (resolved) s = 'cleared';
      else if (r.risk) s = 'exposed';
      else s = 'pending';
    } else if (step.node === 'SUP') s = resolved ? 'cleared' : 'cause';
    else if (resolved) s = 'cleared';
    else if (sc.impact.field > 0 && support > 6) s = 'breach';
    else s = out.some((x) => x === 'breach') ? 'exposed' : 'pending';
    out.push(s);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Geometry: follow the real conveyors between two nodes (rework loops included)
// ---------------------------------------------------------------------------

interface GEdge {
  to: string;
  pts: Pt[];
}
const G: Record<string, GEdge[]> = {};
for (const f of FLOWS) (G[f.from] ??= []).push({ to: f.to, pts: flowPoints(f) });
for (const l of LINKS) (G[l.from] ??= []).push({ to: l.to, pts: linkPoints(l) });

const pathCache = new Map<string, Pt[]>();

export function pathBetween(a: string, b: string): Pt[] {
  const key = `${a}>${b}`;
  const hit = pathCache.get(key);
  if (hit) return hit;
  const prev = new Map<string, { from: string; pts: Pt[] }>();
  const q = [a];
  const seen = new Set([a]);
  while (q.length) {
    const n = q.shift()!;
    if (n === b) break;
    for (const e of G[n] ?? []) {
      if (seen.has(e.to)) continue;
      seen.add(e.to);
      prev.set(e.to, { from: n, pts: e.pts });
      q.push(e.to);
    }
  }
  let pts: Pt[];
  const service = SERVICES.find((sv) => sv.from === a && sv.hall === hallOfNode(b));
  if (service) {
    // a utility reaches a machine along its service line, then across the hall floor
    const end = service.pts[service.pts.length - 1];
    const to = worldPos(b);
    pts = [worldPos(a), ...service.pts.map(([x, y]) => ({ x, y })), { x: end[0], y: to.y }, to];
  } else if (!prev.has(b)) pts = [worldPos(a), worldPos(b)];
  else {
    const segs: Pt[][] = [];
    for (let n = b; n !== a; n = prev.get(n)!.from) segs.unshift(prev.get(n)!.pts);
    pts = [];
    for (const seg of segs) for (const p of seg) {
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 0.5) pts.push(p);
    }
  }
  pathCache.set(key, pts);
  return pts;
}

export function stepFrom(sc: Scenario, i: number): string | null {
  if (i === 0) return null;
  return sc.steps[i].via ?? sc.steps[i - 1].node;
}

// ---------------------------------------------------------------------------
// Reach: plant-wide figures for "how far has it gone"
// ---------------------------------------------------------------------------

export type ZoneState = 'clear' | 'exposed' | 'hit' | 'breach';
export type ZoneId = 'SUP' | HallId | 'CUST';
export const ZONES: { id: ZoneId; label: string }[] = [
  { id: 'SUP', label: 'Supply' },
  ...HALLS.filter((h) => h.id !== 'U').map((h) => ({ id: h.id as ZoneId, label: h.short })),
  { id: 'CUST', label: 'Field' },
];

export interface Reach {
  zones: Record<ZoneId, ZoneState>;
  hit: number; // stations measurably affected
  exposed: number; // stations downstream that will be reached
  halls: number; // halls touched either way
}

export function plantReach(st: Record<string, StationRT>, open: { sc: Scenario; states: StepState[] }[]): Reach {
  const zones = Object.fromEntries([...ZONES.map((z) => z.id), 'U'].map((z) => [z, 'clear'])) as Record<ZoneId, ZoneState>;
  const up = (z: ZoneId, s: ZoneState) => {
    const rank = { clear: 0, exposed: 1, hit: 2, breach: 3 };
    if (rank[s] > rank[zones[z]]) zones[z] = s;
  };
  let hit = 0;
  let exposed = 0;
  for (const d of STATIONS) {
    const r = st[d.id];
    if (r.status === 'alert' || r.mstatus === 'fault') {
      hit++;
      up(d.hall, 'breach');
    } else if (r.status === 'warn' || r.mstatus === 'warn' || r.effect > DRIFT || r.meff > DRIFT) {
      hit++;
      up(d.hall, 'hit');
    } else if (r.risk) {
      exposed++;
      up(d.hall, 'exposed');
    }
  }
  for (const { sc, states } of open) {
    sc.steps.forEach((step, i) => {
      if (step.node !== 'SUP' && step.node !== 'CUST') return;
      const s = states[i];
      if (s === 'cause' || s === 'breach') up(step.node, 'breach');
      else if (s === 'exposed') up(step.node, 'exposed');
    });
  }
  const halls = HALLS.filter((h) => zones[h.id] !== 'clear').length;
  return { zones, hit, exposed, halls };
}

/** Static blast radius: how much of the plant sits downstream of each station. */
export const BLAST = STATIONS.map((d) => {
  const down = [...DOWNSTREAM[d.id]].filter((n) => STATION_BY_ID[n]);
  const halls = new Set(down.map((n) => hallOfNode(n)).filter((h) => h && h !== d.hall));
  return { id: d.id, stations: down.length, halls: halls.size, field: DOWNSTREAM[d.id].has('CUST') };
}).sort((a, b) => b.stations - a.stations);

export const stepUnits = (s: RippleStep) => s.units ?? 0;

/** What each stop of a flaw puts at stake: the suspect units there, at what a part is worth there. */
export function stepStake(sc: Scenario, step: RippleStep) {
  if (step.node === 'CUST') return sc.impact.field * FIELD_COST;
  return stepUnits(step) * (STATION_BY_ID[step.node]?.value ?? 0);
}

/** SEK at risk right now. It climbs toward the incident's full exposure as each stop is reached. */
export function atRisk(sc: Scenario, states: StepState[]) {
  let all = 0;
  let landed = 0;
  sc.steps.forEach((step, i) => {
    const v = stepStake(sc, step);
    all += v;
    if (isHit(states[i])) landed += v;
    else if (states[i] === 'exposed') landed += v * 0.25;
  });
  return all ? sc.impact.exposure * Math.min(1, landed / all) : 0;
}
export const ladderSek = (sc: Scenario) => sc.ladder.map((r) => r.per * r.units);

// ---------------------------------------------------------------------------
// Worth: which fault to fix first
// ---------------------------------------------------------------------------

/** A machine that two or more open faults have landed on. */
export interface Meeting {
  station: string;
  others: string[]; // the other faults that land there, by scenario id
  level: 0 | 1 | 2; // where their drifts put it together: inside limits, degrading, past the limit
  /** Worse together than any one of the faults there makes it alone. */
  compound: boolean;
}

export interface RankedFault {
  sc: Scenario;
  inc: IncidentRT;
  states: StepState[];
  /** SEK kept by fixing it: its whole exposure, the same sum the saved counter gains when the fix is approved. */
  saves: number;
  atRisk: number; // how much of that is in play already
  fixCost: number; // SEK to stop it at its source: the first rung of its ladder
  touches: string[]; // machines it has measurably moved
  clears: string[]; // of those, the ones no other fault holds down: back to normal once this one is fixed
  meets: Meeting[];
}

/** 0 inside limits, 1 degrading, 2 past the limit: where a machine sits once a flaw has moved it this far. */
const levelAt = (id: string, product: number, machine: number): 0 | 1 | 2 => {
  const d = STATION_BY_ID[id];
  const thr = thrOf(id);
  const conf = d.baseline - product;
  const health = d.health - machine;
  const p = d.machineOnly ? 0 : conf < thr ? 2 : conf < thr + WARN_BAND ? 1 : 0;
  const m = health < M_FAULT ? 2 : health < M_WARN ? 1 : 0;
  return p > m ? p : m;
};

/**
 * The open faults, the one most worth fixing first. Each carries what fixing it saves, what the fix
 * costs at its source, the machines it would clear, and where it lands on a machine another fault
 * has also moved: there the drifts add up, so two small faults can breach a limit neither reaches alone.
 */
export function rankFaults(s: { incidents: Record<string, IncidentRT>; st: Record<string, StationRT>; support: number; t: number }): RankedFault[] {
  const open = activeIncidents(s.incidents);
  // what each fault does on its own to every machine it has reached
  const own = open.map(({ sc, inc }) => {
    const at: Record<string, { p: number; m: number }> = {};
    for (const id of new Set([...sc.effects, ...sc.machine].map((e) => e.station))) {
      const p = STATION_BY_ID[id].machineOnly ? 0 : effectFor(sc, inc, id, s.t);
      const m = effectFor(sc, inc, id, s.t, sc.machine);
      if (p > DRIFT || m > DRIFT) at[id] = { p, m };
    }
    return at;
  });
  return open
    .map(({ sc, inc }, k) => {
      const states = stepStates(sc, inc, s.st, s.support);
      const touches = Object.keys(own[k]);
      const meets: Meeting[] = [];
      for (const id of touches) {
        const there = open.map((_, j) => j).filter((j) => own[j][id]);
        if (there.length < 2) continue;
        let p = 0;
        let m = 0;
        let alone = 0;
        for (const j of there) {
          p += own[j][id].p;
          m += own[j][id].m;
          alone = Math.max(alone, levelAt(id, own[j][id].p, own[j][id].m));
        }
        const level = levelAt(id, p, m);
        meets.push({ station: id, others: there.filter((j) => j !== k).map((j) => open[j].sc.id), level, compound: level > alone });
      }
      const first = sc.ladder[0];
      return {
        sc,
        inc,
        states,
        saves: sc.impact.exposure,
        atRisk: atRisk(sc, states),
        fixCost: first.per * first.units,
        touches,
        clears: touches.filter((id) => !meets.some((x) => x.station === id)),
        meets,
      };
    })
    .sort((a, b) => b.saves - a.saves);
}

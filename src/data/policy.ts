// The inspection plan: how each station is watched, and how strict it is.
//
// A quality department already writes this down as a control plan: per process step, the method of
// inspection and the limit that triggers a reaction. Here it is live. Each station has
//   method     what watches the product: a video model, an image model, a sensor rule, ...
//   threshold  the confidence below which the station raises an alert
// A method only sees some flaws. That is what makes the plan matter: take the camera off the seal
// press and the soft-seal incident is next caught where a leak rate is measured, at many times the
// price, or not until the field.

import { DOWNSTREAM, STATIONS, STATION_BY_ID, type Equip, type StationDef } from './plant';
import type { Effect, LadderRung, Scenario } from './scenarios';

export type Method = 'video' | 'image' | 'sensor' | 'acoustic' | 'manual' | 'none';

export interface StationPolicy {
  method: Method;
  threshold: number;
}
export type Plan = Record<string, StationPolicy>;

/** The standard alert limit. Every station starts here; each can be set on its own. */
export const DEFAULT_THRESHOLD = 0.8;

export interface MethodDef {
  id: Method;
  label: string;
  tab: string; // one word, for the picker on the station sheet
  short: string; // three letters for the map
  sees: string;
  misses: string;
  signal: string; // what the station's quality figure is, with this method
  cost: number; // SEK per station per year (default; an assumption the user can edit)
}

export const METHODS: MethodDef[] = [
  { id: 'video', label: 'Video model', tab: 'Video', short: 'VID', sees: 'Motion and process defects: a seal going in off-axis as the press comes down, chatter, a placement drifting', misses: '—', signal: 'video model confidence', cost: 60_000 },
  { id: 'image', label: 'Image model', tab: 'Image', short: 'IMG', sees: 'Static surface and geometry on the finished part: porosity, scratches, coating, labels', misses: 'Anything that only shows in motion', signal: 'image model confidence', cost: 25_000 },
  { id: 'sensor', label: 'Sensor rule', tab: 'Sensor', short: 'SNS', sees: 'One measured value against its limits: weight, laser dimension, hardness, torque, leak rate', misses: 'Anything outside that one value', signal: 'in-spec score', cost: 8_000 },
  { id: 'acoustic', label: 'Acoustic model', tab: 'Acoustic', short: 'AUD', sees: 'Bearing noise, chatter, cavitation, loose fits', misses: 'Visual defects', signal: 'acoustic model confidence', cost: 15_000 },
  { id: 'manual', label: 'Manual sampling', tab: 'Manual', short: 'MAN', sees: 'What the inspector checks, on about 1 unit in 20', misses: 'The units between samples', signal: 'sampled pass rate', cost: 30_000 },
  { id: 'none', label: 'Not inspected', tab: 'None', short: '—', sees: 'Nothing', misses: 'Everything: the next station downstream has to catch it', signal: 'not inspected', cost: 0 },
];
export const METHOD_BY_ID = Object.fromEntries(METHODS.map((m) => [m.id, m])) as Record<Method, MethodDef>;
export const isCamera = (m: Method) => m === 'video' || m === 'image';

/**
 * How much of a typical flaw at this kind of equipment each method picks up (0–1). Used where an
 * incident does not say more precisely, and by the recommender. Engineering judgement, not data.
 */
const AFFINITY: Record<Equip, Partial<Record<Method, number>>> = {
  press: { video: 0.9, image: 0.45, sensor: 0.5, acoustic: 0.2, manual: 0.25 },
  robot: { video: 0.9, image: 0.6, sensor: 0.3, acoustic: 0.1, manual: 0.25 },
  cnc: { video: 0.85, image: 0.6, sensor: 0.5, acoustic: 0.6, manual: 0.3 },
  mill: { video: 0.85, image: 0.6, sensor: 0.5, acoustic: 0.6, manual: 0.3 },
  oven: { video: 0.85, image: 0.7, sensor: 0.4, manual: 0.2 },
  booth: { video: 0.85, image: 0.8, sensor: 0.3, manual: 0.4 },
  wash: { video: 0.6, image: 0.7, sensor: 0.4, manual: 0.3 },
  bench: { video: 0.8, image: 0.85, sensor: 0.6, manual: 0.5 },
  cmm: { video: 0.4, image: 0.4, sensor: 0.95, manual: 0.5 },
  test: { video: 0.4, image: 0.2, sensor: 0.95, acoustic: 0.7, manual: 0.3 },
  kiosk: { video: 0.9, image: 0.9, sensor: 0.5, manual: 0.5 },
  pallet: { video: 0.7, image: 0.6, sensor: 0.8, manual: 0.4 },
  dock: { video: 0.7, image: 0.7, sensor: 0.5, manual: 0.5 },
  util: {},
};
/** Stations whose check is a measurement, whatever the equipment looks like. */
const STATION_AFFINITY: Record<string, Partial<Record<Method, number>>> = {
  A3: { sensor: 0.95, manual: 0.6, image: 0.2, video: 0.2 }, // seal hardness: only a durometer measures it
  E3: { acoustic: 0.95, sensor: 0.8, video: 0.3, image: 0.1, manual: 0.2 }, // vibration and noise test
};
export const capture = (def: StationDef, m: Method) => (m === 'none' ? 0 : (STATION_AFFINITY[def.id] ?? AFFINITY[def.equip])[m] ?? 0);

/** How much of this incident's drop at a station the station's method can see. */
export function seenBy(ef: Effect, def: StationDef, m: Method) {
  if (m === 'none') return 0;
  return ef.seen?.[m] ?? capture(def, m);
}

// ---------------------------------------------------------------------------
// The default plan: a video model on every station that makes a product, so every station sheet
// opens on its camera. The utilities make no product and have no camera. Any station can be put on
// another method from its sheet or from the plan page.
// ---------------------------------------------------------------------------

export function defaultPolicy(def: StationDef): StationPolicy {
  return { method: def.machineOnly ? 'none' : 'video', threshold: DEFAULT_THRESHOLD };
}
export const defaultPlan = (): Plan => Object.fromEntries(STATIONS.map((s) => [s.id, defaultPolicy(s)]));

// ---------------------------------------------------------------------------
// Where an incident is caught under a plan
// ---------------------------------------------------------------------------

/** Machine health below this is a fault. Telemetry watches every machine, whatever the plan. */
const M_FAULT = 0.74;

export interface Catch {
  /** The station that catches it, or null when it gets through to the end. */
  station: string | null;
  how: Method | 'telemetry' | null;
  rung: LadderRung;
  /** True when no station catches it and the last rung is where it surfaces. */
  escaped: boolean;
  /** SEK to contain it at that rung. */
  cost: number;
}

const rungOf = (sc: Scenario, node: string) => sc.ladder.find((r) => r.at.includes(node));

export function caughtAt(sc: Scenario, plan: Plan, offset = 0): Catch {
  for (const step of sc.steps) {
    const def = STATION_BY_ID[step.node];
    if (!def) continue;
    const rung = rungOf(sc, step.node);
    if (!rung) continue;
    // the machine itself: telemetry is always on
    const mef = sc.machine.find((e) => e.station === def.id);
    if (mef && def.health - mef.mag < M_FAULT) return { station: def.id, how: 'telemetry', rung, escaped: false, cost: rung.per * rung.units };
    // the product: only what this station's method can see
    const ef = sc.effects.find((e) => e.station === def.id);
    const p = plan[def.id];
    if (ef && p && p.method !== 'none') {
      const drop = ef.mag * seenBy(ef, def, p.method);
      if (def.baseline - drop < p.threshold + offset) return { station: def.id, how: p.method, rung, escaped: false, cost: rung.per * rung.units };
    }
  }
  const last = sc.ladder[sc.ladder.length - 1];
  return { station: null, how: null, rung: last, escaped: true, cost: last.per * last.units };
}

/** What the same incident would cost if this one station were not inspected. */
export function withoutStation(sc: Scenario, plan: Plan, id: string, offset = 0): Catch {
  return caughtAt(sc, { ...plan, [id]: { ...plan[id], method: 'none' } }, offset);
}

// ---------------------------------------------------------------------------
// What a plan costs and saves per year, and a suggested plan
// ---------------------------------------------------------------------------

export interface Assumptions {
  hours: number; // operating hours per year
  /** The plant's normal defect rate, flaws per million parts. Not a setting: each station's own rate is its share of this, read off the line (sim/planLive.ts). */
  flawsPerMillion: number;
  fieldCost: number; // SEK, long run, for one bad part that reaches a customer: warranty, service, a rebuilt pump
  costs: Record<Method, number>;
  /** Per-station defect rates, flaws per million, as measured in Databricks. Nobody types one: a station without a measured rate has the one read off the line. */
  rates: Record<string, number>;
  /** Set while measured rates are loaded, for the label on the page. */
  ratesFrom: { source: 'databricks'; at: string; stations: number } | null;
  /** How many parts each station is handling against a typical station (1 = typical), where the line is being read (sim/planLive.ts). */
  load?: Record<string, number>;
}

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  hours: 4_000,
  flawsPerMillion: 500,
  fieldCost: 3_720,
  costs: Object.fromEntries(METHODS.map((m) => [m.id, m.cost])) as Record<Method, number>,
  rates: {},
  ratesFrom: null,
};

/** Half a part's value is lost when it is found defective; the rest is recovered by rework. */
const SCRAP = 0.5;
/** Share of flaws the next inspection downstream misses, so they reach the customer. */
const NEXT_MISSES = 0.1;

/** The nearest inspection gate downstream: the gate with the lowest part value at or above this one. */
function nextGate(def: StationDef): StationDef | null {
  let best: StationDef | null = null;
  for (const id of DOWNSTREAM[def.id] ?? []) {
    const g = STATION_BY_ID[id];
    if (!g || !g.gate || g.id === def.id || g.value < def.value) continue;
    if (!best || g.value < best.value) best = g;
  }
  return best;
}

/**
 * SEK saved per flaw caught here instead of further on: the next gate catches most of what this
 * station misses, at a higher part value, and some of the rest reaches the customer.
 */
export function valuePerCatch(def: StationDef, a: Assumptions) {
  const here = def.value * SCRAP;
  const g = nextGate(def);
  const later = g ? (1 - NEXT_MISSES) * g.value * SCRAP + NEXT_MISSES * a.fieldCost : a.fieldCost;
  return Math.max(0, later - here);
}

/** Flaws per million parts at this station: its own rate (measured in Databricks, or read off the line), else the plant's normal one. */
export const rateOf = (def: StationDef, a: Assumptions) => a.rates?.[def.id] ?? a.flawsPerMillion;

/**
 * The share of a method's yearly price that is there however many parts pass: the hardware, its
 * mounting, keeping the model up. The rest is compute, or an inspector's time, per part.
 */
const FIXED_SHARE: Record<Method, number> = { video: 0.55, image: 0.65, acoustic: 0.75, sensor: 0.9, manual: 0.4, none: 1 };

/**
 * What a method costs at this station a year. Its price is for a station of typical throughput;
 * where the line is being read, the per-part share follows what the station actually handles.
 */
export function costOf(def: StationDef, m: Method, a: Assumptions) {
  const load = a.load?.[def.id];
  return a.costs[m] * (load == null ? 1 : FIXED_SHARE[m] + (1 - FIXED_SHARE[m]) * load);
}

export const unitsPerYear = (def: StationDef, a: Assumptions) => def.uph * a.hours;

export function flawsPerYear(def: StationDef, a: Assumptions) {
  return unitsPerYear(def, a) * (rateOf(def, a) / 1e6);
}

/** Every step of a station's yearly saving, for the page to show the sum. */
export function breakdown(def: StationDef, m: Method, a: Assumptions) {
  const units = unitsPerYear(def, a);
  const rate = rateOf(def, a);
  const bad = flawsPerYear(def, a);
  const detect = capture(def, m);
  const caught = bad * detect;
  const here = def.value * SCRAP;
  const g = nextGate(def);
  const later = g ? (1 - NEXT_MISSES) * g.value * SCRAP + NEXT_MISSES * a.fieldCost : a.fieldCost;
  const perCatch = Math.max(0, later - here);
  return { units, rate, bad, detect, caught, here, later, perCatch, next: g, saved: caught * perCatch, cost: costOf(def, m, a) };
}

/** Expected SEK per year this station's method saves, before its own cost. */
export function savedPerYear(def: StationDef, m: Method, a: Assumptions) {
  return flawsPerYear(def, a) * capture(def, m) * valuePerCatch(def, a);
}

export interface Suggestion {
  method: Method;
  net: number; // SEK per year, after the method's cost
}

/** The method with the best saving after cost. */
export function suggest(def: StationDef, a: Assumptions): Suggestion {
  let best: Suggestion = { method: 'none', net: 0 };
  if (def.machineOnly) return best;
  for (const m of METHODS) {
    if (m.id === 'none') continue;
    const net = savedPerYear(def, m.id, a) - costOf(def, m.id, a);
    if (net > best.net) best = { method: m.id, net };
  }
  return best;
}

/** The suggested method for every station. Alert limits stay as they are set in `current`. */
export function suggestedPlan(a: Assumptions, current: Plan = {}): Plan {
  return Object.fromEntries(STATIONS.map((s) => [s.id, { method: suggest(s, a).method, threshold: current[s.id]?.threshold ?? DEFAULT_THRESHOLD }]));
}

export interface PlanTotals {
  spend: number;
  saved: number;
  inspected: number;
  stations: number;
}

export function planTotals(plan: Plan, a: Assumptions): PlanTotals {
  let spend = 0;
  let saved = 0;
  let inspected = 0;
  let stations = 0;
  for (const s of STATIONS) {
    if (s.machineOnly) continue;
    stations++;
    const p = plan[s.id];
    if (!p || p.method === 'none') continue;
    inspected++;
    spend += costOf(s, p.method, a);
    saved += savedPerYear(s, p.method, a);
  }
  return { spend, saved, inspected, stations };
}

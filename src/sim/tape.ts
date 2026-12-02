// Tape: a longer memory than the two minutes each station keeps for its own chart.
//
// On every tick it writes down how far each machine, each hall and the plant
// are from their own normal. The Ripple page draws from it, so an incident can
// be shown from the calm before it up to now, and played back.

import { HALLS, STATIONS, STATION_BY_ID, stationsOf, type HallId } from '../data/plant';
import { SCENARIO_BY_ID, type Scenario } from '../data/scenarios';
import { DRIFT, atRisk, isHit, plantReach, stepStates } from './ripple';
import { TICK, activeIncidents, useSim, type IncidentRT, type StationRT } from './store';

/** Samples kept: 20 minutes at two a second. */
export const CAP = 2400;

const FLOOR = 0.034; // product drift smaller than this is camera noise
const M_FLOOR = 0.03;
const STAIN_FLOOR = 0.08; // the least a lane shows while its machine is off its normal
const KEEP = 0.88; // how much of a lane's stain carries over to the next sample: it deepens, it does not flicker
/** The plant index wanders this far either side of its normal when nothing is wrong. */
export const PQI_BAND = 0.004;

/** Product drift on a 0–1 scale: 0 is inside its own normal, 1 is as bad as it gets. */
export const prodV = (dev: number) => (dev < FLOOR ? 0 : Math.min(1, (dev - FLOOR) / 0.18));
/** Machine drift on the same scale. */
export const machV = (dev: number) => (dev < M_FLOOR ? 0 : Math.min(1, (dev - M_FLOOR) / 0.16));

const series = () => new Float32Array(CAP);
const perStation = () => Object.fromEntries(STATIONS.map((s) => [s.id, series()])) as Record<string, Float32Array>;
const perHall = () => Object.fromEntries(HALLS.map((h) => [h.id, series()])) as Record<HallId, Float32Array>;

export const tape = {
  /** Samples written so far. The newest sits at (count - 1) % CAP. */
  count: 0,
  /** Sim time of the newest sample. */
  t: 0,
  dev: perStation(), // product: normal confidence minus what the camera sees
  mdev: perStation(), // machine: normal health minus health
  // The stain in a machine's lane, 0–1. It is there from the moment a flaw measurably lands on the
  // machine until the machine is back inside its normal, and nowhere else: the same moment its
  // hall lane lifts and the flaw's route arrives. Noise on a healthy machine leaves no mark.
  heat: perStation(), // its parts
  mheat: perStation(), // the machine itself
  hall: perHall(), // the deepest stain among the hall's machines, 0–1
  hallN: perHall(), // machines in the hall that are measurably off
  pqi: series(), // plant quality index
  sek: series(), // SEK at risk
  hit: series(), // machines measurably off, plant-wide
};

export const tapeLen = () => Math.min(tape.count, CAP);
/** A sample by age: 0 is the newest, 1 the one before it. */
export const at = (s: Float32Array, age: number) => s[(tape.count - 1 - age) % CAP];
/** The age of the sample nearest a sim time, kept inside what the tape holds. */
export const ageAt = (t: number) => Math.max(0, Math.min(tapeLen() - 1, Math.round((tape.t - t) / TICK)));

const HALL_LIST = HALLS.map((h) => ({ id: h.id, list: stationsOf(h.id) }));
const zeros = () => Object.fromEntries(STATIONS.map((s) => [s.id, 0])) as Record<string, number>;
let glow = zeros(); // each lane's stain as it stood at the last sample
let mglow = zeros();

/** Whether a machine's parts, and the machine itself, are off their normal. */
type Off = (id: string) => { parts: boolean; machine: boolean };
const NOT_OFF = { parts: false, machine: false };

function write(dev: (id: string) => number, mdev: (id: string) => number, off: Off, pqi: number, sek: number, hit: number) {
  const i = tape.count % CAP;
  for (const { id, list } of HALL_LIST) {
    let worst = 0;
    let n = 0;
    for (const d of list) {
      const p = dev(d.id);
      const m = mdev(d.id);
      const o = off(d.id);
      tape.dev[d.id][i] = p;
      tape.mdev[d.id][i] = m;
      // smoothed, and never blank while the machine is off, so a lane colours exactly when the
      // flaw lands and does not break up when a reading hovers near the noise floor
      const hp = (glow[d.id] = o.parts ? Math.max(STAIN_FLOOR, glow[d.id] * KEEP + prodV(p) * (1 - KEEP)) : 0);
      const hm = (mglow[d.id] = o.machine ? Math.max(STAIN_FLOOR, mglow[d.id] * KEEP + machV(m) * (1 - KEEP)) : 0);
      tape.heat[d.id][i] = hp;
      tape.mheat[d.id][i] = hm;
      worst = Math.max(worst, hp, hm);
      if (o.parts || o.machine) n++;
    }
    // a hall lane is the outline of its machines' lanes: it lifts with the first and follows the worst
    tape.hall[id][i] = worst;
    tape.hallN[id][i] = n;
  }
  tape.pqi[i] = pqi;
  tape.sek[i] = sek;
  tape.hit[i] = hit;
  tape.count++;
}

type Sim = ReturnType<typeof useSim.getState>;

// Where each stop of an open flaw sits on the clock, as last noted. Two kinds of stop need it. One
// that is not a machine has no lane to stain: the field is reached when its complaints are linked
// to the flaw, and the note is the only record of when. And once a flaw is fixed its machines go
// back to normal one by one: their stops stay where they were, so the stains keep their numbers.
interface Stop {
  t: number;
  /** False for a machine the flaw went past without its inspection picking it up. */
  seen: boolean;
}
const noted = new Map<string, Stop>();
const stopKey = (inc: IncidentRT, i: number) => `${inc.id}@${inc.start}:${i}`;

/**
 * When a flaw got to a stop on its route, as of a moment on the clock: null while it is still to
 * come. `seen` is false for a machine the flaw went past without its inspection picking it up
 * (a check that passed the parts): it has a place on the clock, and no stain.
 */
export function stopAt(sc: Scenario, inc: IncidentRT, i: number, st: Record<string, StationRT>, asOf = Infinity): Stop | null {
  const step = sc.steps[i];
  const by = (t: number | null | undefined, seen = true) => (t != null && t <= asOf ? { t, seen } : null);
  if (step.node === 'SUP') return by(inc.start);
  const r = st[step.node];
  const was = noted.get(stopKey(inc, i));
  if (!r) return by(was?.t);
  if (r.hitAt != null) return by(r.hitAt);
  if (inc.resolvedAt != null) return by(was?.t, was?.seen);
  let next = Infinity;
  for (let j = i + 1; j < sc.steps.length; j++) {
    const h = st[sc.steps[j].node]?.hitAt;
    if (h != null && h <= asOf && h < next) next = h;
  }
  if (next === Infinity) return null;
  // the parts were here when the scenario says they were, and before they were anywhere later
  let delay = Infinity;
  for (const ef of sc.effects) if (ef.station === step.node) delay = Math.min(delay, ef.delay);
  for (const ef of sc.machine) if (ef.station === step.node) delay = Math.min(delay, ef.delay);
  return by(Math.min(inc.start + (delay === Infinity ? 0 : delay), next), false);
}

/** Start again from the two minutes of history every station already carries. */
function seed(s: Sim) {
  tape.count = 0;
  glow = zeros();
  mglow = zeros();
  noted.clear();
  const n = s.plantHist.length;
  for (let j = 0; j < n; j++) {
    write(
      (id) => {
        const h = s.st[id].hist;
        const k = h.length - n + j;
        return STATION_BY_ID[id].baseline - (h[Math.max(0, k - 1)] + h[Math.max(0, k)] + h[Math.min(h.length - 1, Math.max(0, k + 1))]) / 3;
      },
      (id) => {
        const h = s.st[id].hHist;
        return STATION_BY_ID[id].health - h[Math.max(0, h.length - n + j)];
      },
      () => NOT_OFF,
      s.plantHist[j],
      0,
      0,
    );
  }
  tape.t = s.t;
}

function record(s: Sim) {
  const open = activeIncidents(s.incidents).map(({ sc, inc }) => ({ sc, inc, states: stepStates(sc, inc, s.st, s.support) }));
  const reach = plantReach(s.st, open);
  let sek = 0;
  for (const { sc, inc, states } of open) {
    sek += atRisk(sc, states);
    sc.steps.forEach((step, i) => {
      if (step.node === 'SUP') return;
      const key = stopKey(inc, i);
      if (STATION_BY_ID[step.node]) {
        const w = stopAt(sc, inc, i, s.st);
        if (w) noted.set(key, w);
      } else if (isHit(states[i]) && !noted.has(key)) noted.set(key, { t: s.t, seen: true });
    });
  }
  write(
    (id) => {
      // the mean of three frames, so one noisy frame does not read as drift
      const h = s.st[id].hist;
      const n = h.length;
      return STATION_BY_ID[id].baseline - (h[n - 1] + h[Math.max(0, n - 2)] + h[Math.max(0, n - 3)]) / 3;
    },
    (id) => STATION_BY_ID[id].health - s.st[id].health,
    (id) => {
      const r = s.st[id];
      return { parts: r.status !== 'ok' || r.effect > DRIFT, machine: r.mstatus !== 'ok' || r.meff > DRIFT };
    },
    s.plantHist[s.plantHist.length - 1],
    sek,
    reach.hit,
  );
  tape.t = s.t;
}

/** The incidents a timeline is built around: the open ones, and any closed in the last minute. */
export function story(s: Sim) {
  const list = Object.values(s.incidents).filter((i) => i.resolvedAt == null || s.t - i.resolvedAt < 60);
  if (!list.length) return null;
  let start = Infinity;
  let last = -Infinity;
  for (const inc of list) {
    start = Math.min(start, inc.start);
    last = Math.max(last, inc.start);
    const sc = SCENARIO_BY_ID[inc.id];
    sc.steps.forEach((_, i) => {
      const w = stopAt(sc, inc, i, s.st);
      if (w) last = Math.max(last, w.t);
    });
  }
  return { start, last, list };
}

/** How much of the past a timeline shows, in sim seconds: enough to hold the whole incident. */
export function fitSpan(s: Sim, st: ReturnType<typeof story>) {
  if (!st) return 120;
  return Math.max(120, Math.min(CAP * TICK, (s.t - st.start) * 1.3 + 14));
}

const listeners = new Set<() => void>();
/** Called after every new sample. */
export function onTape(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

let clock0 = NaN;
function follow(s: Sim) {
  if (s.clock0 !== clock0 || s.t < tape.t) {
    clock0 = s.clock0;
    seed(s);
  } else if (s.t > tape.t) record(s);
  else return;
  for (const fn of listeners) fn();
}

follow(useSim.getState());
const stop = useSim.subscribe(follow);
if (import.meta.hot) import.meta.hot.dispose(stop);

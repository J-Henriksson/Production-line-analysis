// Tape: a longer memory than the two minutes each station keeps for its own chart.
//
// On every tick it writes down how far each machine, each hall and the plant
// are from their own normal. The Ripple page draws from it, so an incident can
// be shown from the calm before it up to now, and played back.

import { HALLS, STATIONS, STATION_BY_ID, stationsOf, type HallId } from '../data/plant';
import { SCENARIO_BY_ID } from '../data/scenarios';
import { DRIFT, atRisk, plantReach, stepStates } from './ripple';
import { TICK, activeIncidents, useSim } from './store';

/** Samples kept: 20 minutes at two a second. */
export const CAP = 2400;

const FLOOR = 0.034; // product drift smaller than this is camera noise
const M_FLOOR = 0.03;
const HALL_FLOOR = 0.08; // the least a hall lane shows while one of its machines is off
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
  hall: perHall(), // the worst machine in the hall, 0–1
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
const lift = Object.fromEntries(HALLS.map((h) => [h.id, 0])) as Record<HallId, number>;

function write(dev: (id: string) => number, mdev: (id: string) => number, off: (id: string) => boolean, pqi: number, sek: number, hit: number) {
  const i = tape.count % CAP;
  for (const { id, list } of HALL_LIST) {
    let worst = 0;
    let n = 0;
    for (const d of list) {
      const p = dev(d.id);
      const m = mdev(d.id);
      tape.dev[d.id][i] = p;
      tape.mdev[d.id][i] = m;
      worst = Math.max(worst, prodV(p), machV(m));
      if (off(d.id)) n++;
    }
    // smoothed, and never flat while one of its machines is off, so the lane lifts exactly when
    // the flaw lands and does not break up when a reading hovers near the noise floor
    const sm = (lift[id] = lift[id] * 0.6 + worst * 0.4);
    tape.hall[id][i] = n > 0 ? Math.max(sm, HALL_FLOOR) : 0;
    tape.hallN[id][i] = n;
  }
  tape.pqi[i] = pqi;
  tape.sek[i] = sek;
  tape.hit[i] = hit;
  tape.count++;
}

type Sim = ReturnType<typeof useSim.getState>;

/** Start again from the two minutes of history every station already carries. */
function seed(s: Sim) {
  tape.count = 0;
  for (const h of HALLS) lift[h.id] = 0;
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
      () => false,
      s.plantHist[j],
      0,
      0,
    );
  }
  tape.t = s.t;
}

function record(s: Sim) {
  const open = activeIncidents(s.incidents).map(({ sc, inc }) => ({ sc, states: stepStates(sc, inc, s.st, s.support) }));
  const reach = plantReach(s.st, open);
  let sek = 0;
  for (const { sc, states } of open) sek += atRisk(sc, states);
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
      return r.status !== 'ok' || r.mstatus !== 'ok' || r.effect > DRIFT || r.meff > DRIFT;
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
    for (const step of SCENARIO_BY_ID[inc.id].steps) {
      const h = s.st[step.node]?.hitAt;
      if (h != null) last = Math.max(last, h);
    }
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

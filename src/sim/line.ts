// The pace of the line.
//
// One clock drives the parts on the map's belts and every station view. A part reaching a station
// on the drawing is the same moment its camera shows the next one coming in, its sensor logs the
// next reading, and its count goes up by one.

import { useEffect, useState } from 'react';
import { FLOWS, STATIONS, STATION_BY_ID, flowPoints, flowUph, polyLength, type StationDef } from '../data/plant';
import { TICK, unitsPerSecond, useSim, type StationRT } from './store';

/**
 * Parts ride one station apart on every belt, so a belt's speed is its throughput times this
 * spacing: a part takes one machine cycle to reach the next machine.
 */
export const PITCH = 170;

let banked = 0;
let since: number | null = null;

export const lineClock = {
  /** Seconds the line has run on screen. It stops while production is paused. */
  now: () => banked + (since == null ? 0 : (performance.now() - since) / 1000),
  get running() {
    return since != null;
  },
  set(on: boolean) {
    if (on === (since != null)) return;
    if (on) since = performance.now();
    else {
      banked += (performance.now() - since!) / 1000;
      since = null;
    }
  },
};
lineClock.set(useSim.getState().running);
useSim.subscribe((s) => lineClock.set(s.running));

interface Cycle {
  rate: number; // parts per second on screen
  lead: number; // cycles a part spends on the belt that feeds the station
  first: number; // the running number the shift had reached when the clock started
}

const CYCLES: Record<string, Cycle> = {};
for (const def of STATIONS) {
  // A part arrives when the belt that feeds the station at its own pace delivers one. A station fed
  // at another pace (a merge of two lanes) keeps time with the parts it sends on instead.
  const feeds = FLOWS.filter((f) => f.to === def.id && !f.rework && Math.abs(flowUph(f.from, f.to) - def.uph) < 0.5);
  const feed = feeds.find((f) => STATION_BY_ID[f.from]) ?? feeds[0];
  CYCLES[def.id] = {
    rate: unitsPerSecond(def.uph),
    lead: feed ? polyLength(flowPoints(feed)) / PITCH : 0,
    first: Math.round(def.uph * 6.3),
  };
}

export interface Unit {
  /** The part's running number today. */
  n: number;
  /** How far through its cycle the part is: 0 as it arrives, 1 as the next one does. */
  f: number;
  /** Parts per second on screen. */
  rate: number;
}

/** The part at a station at line time `t` (now by default). */
export function unitAt(id: string, t = lineClock.now()): Unit {
  const c = CYCLES[id];
  if (!c || c.rate <= 0) return { n: 0, f: 0, rate: 0 };
  const u = t * c.rate - c.lead;
  const k = Math.floor(u);
  return { n: c.first + k, f: u - k, rate: c.rate };
}

/** A repeatable number in 0..1 for a station's nth part, so every view of that part agrees about it. */
export function unitRand(id: string, n: number, channel = 0) {
  let h = 2166136261 ^ channel;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ n, 2654435761);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The station's quality figure as it stood when the part `back` parts ago was at the station. */
export function confAtUnit(id: string, r: StationRT, back: number, u = unitAt(id)) {
  if (u.rate <= 0 || back <= 0) return r.conf;
  const ago = (back + u.f - 0.5) / u.rate;
  return r.hist[Math.max(0, r.hist.length - 1 - Math.round(ago / TICK))];
}

/** The share of parts a station flags at this quality figure: its normal defect share, more as it drifts. */
export const flagShare = (def: StationDef, conf: number) => Math.min(0.9, Math.max(0.01, (def.baseline - conf) * 3.2 + (1 - def.baseline)));

/** Whether the nth part is flagged, and the score the model puts on that. The same answer every time it is asked. */
export function unitVerdict(def: StationDef, n: number, conf: number) {
  const ok = unitRand(def.id, n, 1) >= flagShare(def, conf);
  const j = unitRand(def.id, n, 2);
  return { ok, score: ok ? Math.min(0.99, conf + j * 0.02) : 0.6 + j * 0.35 };
}

// one ticker for every view that waits for the next part
const waiting = new Map<() => void, { id: string; n: number }>();
let ticker = 0;
function tickUnits() {
  for (const [fn, w] of waiting) {
    const n = unitAt(w.id).n;
    if (n !== w.n) {
      w.n = n;
      fn();
    }
  }
}

/** The running number of the part at a station. Re-renders when the next part arrives. */
export function useUnit(id: string) {
  const [n, setN] = useState(() => unitAt(id).n);
  useEffect(() => {
    const fn = () => setN(unitAt(id).n);
    fn();
    waiting.set(fn, { id, n: unitAt(id).n });
    if (!ticker) ticker = window.setInterval(tickUnits, 100);
    return () => {
      waiting.delete(fn);
      if (!waiting.size) {
        clearInterval(ticker);
        ticker = 0;
      }
    };
  }, [id]);
  return n;
}

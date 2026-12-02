import { create } from 'zustand';
import {
  CAMS, COMPONENTS, DOWNSTREAM, HALLS, PUMP_VALUE, STATIONS, STATION_BY_ID, stationsOf,
  type CompDef, type HallId, type StationDef,
} from '../data/plant';
import { SCENARIOS, SCENARIO_BY_ID, type Scenario } from '../data/scenarios';
import { seenBy } from '../data/policy';
import { methodOf, thrOf, usePolicy } from './policy';

export type Status = 'ok' | 'warn' | 'alert';
export type NodeState = Status | 'risk';
export type MachState = 'ok' | 'warn' | 'fault';
/** Machine health below these raises a warning, then a fault. Fixed: wear is not a matter of taste. */
export const M_WARN = 0.86;
export const M_FAULT = 0.74;
/** Product confidence this far above the alert threshold already counts as degrading. */
export const WARN_BAND = 0.05;

export const TICK = 0.5; // seconds per sim tick
export const HIST = 240; // samples kept (2 min)
const FORECAST_WINDOW = 28;
/** Share of a part's value lost when it is found defective (the rest is recovered by rework). */
const SCRAP = 0.5;
/** What catching a flaw at a station saves: the work that would otherwise have been built on top of it. */
const catchSaves = (def: StationDef) => Math.max(0, PUMP_VALUE - def.value) * SCRAP;
/** Saved through quality control this year, up to the start of today's shift. */
export const SAVED_BEFORE_TODAY = 14_180_000;
export const TIME_SCALE = 14; // sim-seconds per real second, for forecast ETAs
/**
 * Parts a station rated at `uph` gets through per real second on screen. The one definition of
 * production pace: the counters and the conveyors on the map both use it, so a part reaches a
 * station each time its count goes up by one.
 */
export const unitsPerSecond = (uph: number) => (uph / 3600) * TIME_SCALE * 0.4;

export interface StationRT {
  conf: number;
  noise: number;
  hist: number[];
  status: Status;
  risk: boolean;
  forecast: number | null; // minutes until predicted breach
  surprise: number;
  defects: number;
  inspected: number;
  effect: number;
  hitAt: number | null; // sim time the flaw first measurably landed here
  // the machine itself
  health: number;
  hNoise: number;
  hHist: number[];
  meff: number; // how far below normal the machine is running
  mcomp: string | null; // the component responsible
  mstatus: MachState;
  lost: number; // SEK lost here today: scrap and rework at this station's part value, plus slow running
  saved: number; // SEK saved here today: flaws caught at this station instead of at the end of the line
}

export interface IncidentRT {
  id: string;
  start: number;
  resolvedAt: number | null;
  approved: boolean;
}

export interface AlertItem {
  id: number;
  t: number;
  clock: number;
  kind: 'critical' | 'warning' | 'prediction' | 'resolved' | 'info';
  station?: string;
  title: string;
  body: string;
}

export interface LogLine {
  id: number;
  clock: number;
  cam: string;
  conf: number;
  surprise: number;
  ms: number;
  cls: string;
  level: Status;
}

interface SimState {
  t: number;
  clock0: number;
  st: Record<string, StationRT>;
  incidents: Record<string, IncidentRT>;
  alerts: AlertItem[];
  log: LogLine[];
  plantHist: number[];
  units: number;
  avoided: number;
  support: number;
  auto: boolean;
  autoFired: boolean;
  running: boolean;
  tick: () => void;
  trigger: (id: string) => void;
  resolve: (id: string) => void;
  reset: () => void;
  setAuto: (v: boolean) => void;
  setRunning: (v: boolean) => void;
}

let uid = 1;
const randn = () => {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (a: number, b: number, x: number) => {
  if (b <= a) return x >= a ? 1 : 0;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function initStations(): Record<string, StationRT> {
  const out: Record<string, StationRT> = {};
  for (const s of STATIONS) {
    const hist: number[] = [];
    let n = 0;
    const hHist: number[] = [];
    let hn = 0;
    for (let i = 0; i < HIST; i++) {
      n = n * 0.86 + randn() * 0.0065;
      hist.push(s.machineOnly ? s.baseline : clamp(s.baseline + n, 0.3, 0.996));
      hn = hn * 0.93 + randn() * 0.0028;
      hHist.push(clamp(s.health + hn, 0.3, 0.995));
    }
    out[s.id] = {
      conf: hist[hist.length - 1],
      noise: n,
      hist,
      status: 'ok',
      risk: false,
      forecast: null,
      surprise: 0.06 + Math.random() * 0.05,
      defects: Math.round((1 - s.baseline) * s.uph * 0.6),
      inspected: Math.round(s.uph * 6.3),
      effect: 0,
      hitAt: null,
      health: hHist[hHist.length - 1],
      hNoise: hn,
      hHist,
      meff: 0,
      mcomp: null,
      mstatus: 'ok',
      lost: Math.round((1 - s.baseline) * s.uph * 0.6) * s.value * SCRAP,
      saved: s.machineOnly ? 0 : Math.round((1 - s.baseline) * s.uph * 0.6) * catchSaves(s),
    };
  }
  return out;
}

function initPlantHist(st: Record<string, StationRT>) {
  const h: number[] = [];
  for (let i = 0; i < HIST; i++) {
    let sum = 0;
    for (const s of CAMS) sum += st[s.id].hist[i];
    h.push(sum / CAMS.length);
  }
  return h;
}

/** How far one incident alone moves a station at sim time `t`: product by default, machine with `sc.machine`. */
export function effectFor(sc: Scenario, inc: IncidentRT, station: string, t: number, list = sc.effects) {
  let e = 0;
  for (const ef of list) {
    if (ef.station !== station) continue;
    const on = smooth(inc.start + ef.delay, inc.start + ef.delay + ef.ramp, t);
    const off = inc.resolvedAt == null ? 1 : 1 - smooth(inc.resolvedAt + ef.delay * 0.15, inc.resolvedAt + 7 + ef.delay * 0.25, t);
    e += ef.mag * on * off;
  }
  return e;
}

function nextMach(prev: MachState, h: number): MachState {
  if (h < M_FAULT || (prev === 'fault' && h < M_FAULT + 0.015)) return 'fault';
  if (h < M_WARN || (prev === 'warn' && h < M_WARN + 0.012)) return 'warn';
  return 'ok';
}

function nextStatus(prev: Status, c: number, thr: number, base: number): Status {
  // the warning band sits between the limit and the station's normal, so a strict limit on a
  // station that normally runs close to it does not leave it permanently "degrading"
  const warnT = thr + Math.min(WARN_BAND, Math.max(0.012, (base - thr) / 2));
  if (prev === 'alert' && c < thr + 0.012) return 'alert';
  if (c < thr) return 'alert';
  if (prev === 'warn' && c < warnT + 0.01) return 'warn';
  if (c < warnT) return 'warn';
  return 'ok';
}

function slope(h: number[]) {
  const n = Math.min(FORECAST_WINDOW, h.length);
  const ys = h.slice(h.length - n);
  const mx = (n - 1) / 2;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - mx) * (ys[i] - my);
    den += (i - mx) * (i - mx);
  }
  return num / den / TICK; // per second
}

export function confSlope(h: number[]) {
  return slope(h);
}

export const fmtClock = (ms: number, withMs = false) => {
  const d = new Date(ms);
  const p = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${withMs ? '.' + p(d.getMilliseconds(), 3) : ''}`;
};

/** Plant minutes elapsed for a span of sim seconds (the plant clock runs faster than the wall clock). */
export const plantMin = (simSeconds: number) => (simSeconds * TIME_SCALE) / 60;

export const camId = (s: StationDef) => `CAM-${s.hall}-${s.id.slice(1).padStart(2, '0')}`;

const initial = () => {
  const st = initStations();
  return {
    t: 0,
    clock0: Date.now(),
    st,
    incidents: {} as Record<string, IncidentRT>,
    alerts: [
      { id: uid++, t: -620, clock: Date.now() - 620_000, kind: 'resolved' as const, station: 'F3', title: 'Palletizer PAL-1 recovered', body: 'Stack lean resolved after wrap tension reset.' },
      { id: uid++, t: -1460, clock: Date.now() - 1_460_000, kind: 'info' as const, station: 'B3', title: 'Model update deployed', body: '5-Axis Mill M3 probe v3.2 → v3.3 (shadow test passed).' },
    ],
    log: [] as LogLine[],
    plantHist: initPlantHist(st),
    units: 1842,
    avoided: 0,
    support: 3,
    autoFired: false,
  };
};

export const useSim = create<SimState>((set, get) => ({
  ...initial(),
  auto: new URLSearchParams(location.search).get('auto') !== '0',
  running: true,

  tick: () => {
    const s = get();
    if (!s.running) return;
    const t = s.t + TICK;
    const clock = s.clock0 + t * 1000;
    const pol = usePolicy.getState();
    const newAlerts: AlertItem[] = [];
    const st: Record<string, StationRT> = {};

    // Effects from incidents
    const effects: Record<string, number> = {};
    const targets: Record<string, number> = {};
    const meffects: Record<string, number> = {};
    const mcomps: Record<string, string> = {};
    for (const inc of Object.values(s.incidents)) {
      const sc = SCENARIO_BY_ID[inc.id];
      for (const ef of sc.effects) {
        // a station only sees as much of a flaw as its inspection method can pick up
        const seen = seenBy(ef, STATION_BY_ID[ef.station], methodOf(ef.station, pol));
        effects[ef.station] = (effects[ef.station] ?? 0) + effectFor(sc, inc, ef.station, t) * seen;
        if (inc.resolvedAt == null) targets[ef.station] = (targets[ef.station] ?? 0) + ef.mag * seen;
      }
      for (const ef of sc.machine) {
        const v = effectFor(sc, inc, ef.station, t, sc.machine);
        meffects[ef.station] = (meffects[ef.station] ?? 0) + v;
        if (ef.comp && v > 0.01) mcomps[ef.station] = ef.comp;
      }
    }

    let sum = 0;
    for (const def of STATIONS) {
      const prev = s.st[def.id];
      const thr = thrOf(def.id, pol);
      // a station with no product inspection has no quality reading of its own
      const watched = !def.machineOnly && methodOf(def.id, pol) !== 'none';
      const noise = prev.noise * 0.86 + randn() * 0.0065;
      const eff = watched ? effects[def.id] ?? 0 : 0;
      const jitter = eff > 0.04 ? randn() * 0.012 * Math.min(1, eff * 5) : 0;
      const conf = watched ? clamp(def.baseline - eff + noise + jitter, 0.3, 0.996) : def.baseline;
      // machine health runs on its own clock: slower noise, its own causes
      const meff = meffects[def.id] ?? 0;
      const hNoise = prev.hNoise * 0.93 + randn() * 0.0028;
      const health = clamp(def.health - meff + hNoise + (meff > 0.04 ? randn() * 0.006 : 0), 0.3, 0.995);
      const hHist = prev.hHist.length >= HIST ? prev.hHist.slice(1) : prev.hHist.slice();
      hHist.push(health);
      const mstatus = nextMach(prev.mstatus, health);
      const hist = prev.hist.length >= HIST ? prev.hist.slice(1) : prev.hist.slice();
      hist.push(conf);
      const status = watched ? nextStatus(prev.status, conf, thr, def.baseline) : 'ok';

      // forecast
      let forecast: number | null = null;
      const willBreach = def.baseline - (targets[def.id] ?? 0) < thr + 0.01 && eff > 0.02;
      if (status !== 'alert' && willBreach) {
        const sl = slope(hist);
        if (sl < -0.0028) {
          const eta = (conf - thr) / -sl;
          if (eta > 0 && eta < 70) forecast = Math.max(1, Math.round((eta * TIME_SCALE) / 60));
        }
      }

      const surprise = clamp(0.05 + Math.max(0, def.baseline - conf) * 2.6 + Math.abs(noise) * 2 + Math.random() * 0.03, 0, 0.99);
      const pDef = clamp((1 - conf) * 0.9, 0, 1);
      const inspectedInc = unitsPerSecond(def.uph) * TICK;
      const hitNow = watched && Math.random() < pDef * inspectedInc;
      const defects = prev.defects + (hitNow ? 1 : 0);

      const hitAt = Math.max(eff, meff) > 0.015 ? prev.hitAt ?? t : Math.max(eff, meff) < 0.004 ? null : prev.hitAt;
      // a defect found here costs what the part is worth here; a machine below par costs output
      const lost = prev.lost + (hitNow ? def.value * SCRAP : 0) + (meff > 0.03 ? meff * def.uph * (def.value || 900) * 0.0012 : 0);
      st[def.id] = { conf, noise, hist, status, risk: false, forecast, surprise, defects, inspected: prev.inspected + inspectedInc, effect: eff, hitAt, health, hNoise, hHist, meff, mcomp: mcomps[def.id] ?? null, mstatus, lost, saved: prev.saved + (hitNow ? catchSaves(def) : 0) };
      if (!def.machineOnly) sum += conf;

      // transitions → alerts
      if (status === 'alert' && prev.status !== 'alert') {
        newAlerts.push({ id: uid++, t, clock, kind: 'critical', station: def.id, title: `${def.name} below threshold`, body: `Confidence ${conf.toFixed(3)} < ${thr.toFixed(2)} · ${topDefect(def.id, s.incidents)}` });
      } else if (status === 'warn' && prev.status === 'ok') {
        newAlerts.push({ id: uid++, t, clock, kind: 'warning', station: def.id, title: `${def.name} degrading`, body: `Confidence ${conf.toFixed(2)} inside warning band` });
      } else if (status === 'ok' && prev.status === 'alert') {
        newAlerts.push({ id: uid++, t, clock, kind: 'resolved', station: def.id, title: `${def.name} recovered`, body: `Confidence back to ${conf.toFixed(2)}` });
      }
      if (mstatus === 'fault' && prev.mstatus !== 'fault') {
        newAlerts.push({ id: uid++, t, clock, kind: 'critical', station: def.id, title: `${def.name}: machine fault`, body: `Health ${(health * 100).toFixed(0)} % · ${compName(def, mcomps[def.id])}` });
      } else if (mstatus === 'warn' && prev.mstatus === 'ok') {
        newAlerts.push({ id: uid++, t, clock, kind: 'warning', station: def.id, title: `${def.name}: machine degrading`, body: `Health ${(health * 100).toFixed(0)} % · ${compName(def, mcomps[def.id])}` });
      } else if (mstatus === 'ok' && prev.mstatus === 'fault') {
        newAlerts.push({ id: uid++, t, clock, kind: 'resolved', station: def.id, title: `${def.name}: machine recovered`, body: `Health back to ${(health * 100).toFixed(0)} %` });
      }
      if (forecast != null && prev.forecast == null && status !== 'alert') {
        newAlerts.push({ id: uid++, t, clock, kind: 'prediction', station: def.id, title: `Predicted breach · ${def.name}`, body: `Trend crosses ${thr.toFixed(2)} in ~${forecast} min` });
      }
    }

    // Suspect parts: downstream of an alerting station, but only the stops on an open incident's
    // route. A flaw travels inside the parts, so the other stations they pass are not at risk.
    const onRoute = new Set<string>();
    for (const inc of Object.values(s.incidents)) {
      if (inc.resolvedAt != null) continue;
      for (const step of SCENARIO_BY_ID[inc.id]?.steps ?? []) onRoute.add(step.node);
    }
    for (const def of STATIONS) {
      if (st[def.id].status !== 'alert' && st[def.id].mstatus !== 'fault') continue;
      for (const d of DOWNSTREAM[def.id]) {
        if (st[d] && st[d].status !== 'alert' && onRoute.has(d)) st[d].risk = true;
      }
    }

    // Support cases surface as the detective links them: after the flaw has shown at the last
    // machine on its route, so the field is the last stop it reaches, as it is the last one listed
    let support = 3;
    for (const inc of Object.values(s.incidents)) {
      const sc = SCENARIO_BY_ID[inc.id];
      if (sc.supportCases) support += Math.round((sc.supportCases - 3) * smooth(inc.start + 24, inc.start + 44, t));
    }

    // Log lines
    const log = s.log.slice(-60);
    const picks = 3;
    for (let i = 0; i < picks; i++) {
      const alerting = CAMS.filter((d) => st[d.id].status !== 'ok');
      const def = alerting.length && Math.random() < 0.45 ? alerting[Math.floor(Math.random() * alerting.length)] : CAMS[Math.floor(Math.random() * CAMS.length)];
      const r = st[def.id];
      log.push({
        id: uid++,
        clock: clock - Math.random() * 480,
        cam: camId(def),
        conf: r.conf,
        surprise: r.surprise,
        ms: Math.round(31 + Math.random() * 14 + (r.status === 'alert' ? 6 : 0)),
        cls: r.status === 'alert' ? topDefect(def.id, s.incidents) : def.classes[0],
        level: r.status,
      });
    }

    const plantHist = s.plantHist.slice(1);
    plantHist.push(sum / CAMS.length);

    const totalUph = CAMS.reduce((a, d) => a + d.uph, 0) / 7;

    let autoFired = s.autoFired;
    let incidents = s.incidents;
    if (s.auto && !autoFired && t >= 18) {
      autoFired = true;
      incidents = { ...incidents, seal: { id: 'seal', start: t, resolvedAt: null, approved: false } };
    }

    set({
      t,
      st,
      incidents,
      autoFired,
      alerts: [...newAlerts.reverse(), ...s.alerts].slice(0, 40),
      log,
      plantHist,
      support,
      units: s.units + (totalUph / 3600) * TICK * TIME_SCALE * 0.3,
    });
  },

  trigger: (id) => {
    const s = get();
    const cur = s.incidents[id];
    if (cur && cur.resolvedAt == null) return;
    const sc = SCENARIO_BY_ID[id];
    set({
      incidents: { ...s.incidents, [id]: { id, start: s.t, resolvedAt: null, approved: false } },
      alerts: [{ id: uid++, t: s.t, clock: s.clock0 + s.t * 1000, kind: 'info' as const, station: sc.origin, title: `Watching ${STATION_BY_ID[sc.origin].name}`, body: 'Prediction error rising on the camera stream' }, ...s.alerts].slice(0, 40),
    });
  },

  resolve: (id) => {
    const s = get();
    const inc = s.incidents[id];
    if (!inc || inc.resolvedAt != null) return;
    const sc = SCENARIO_BY_ID[id];
    set({
      incidents: { ...s.incidents, [id]: { ...inc, resolvedAt: s.t, approved: true } },
      avoided: s.avoided + sc.impact.exposure,
      alerts: [{ id: uid++, t: s.t, clock: s.clock0 + s.t * 1000, kind: 'resolved' as const, station: sc.origin, title: `${sc.code} actions approved`, body: `${sc.actions.length} actions dispatched · audit #A-${7700 + Math.floor(Math.random() * 99)}` }, ...s.alerts].slice(0, 40),
    });
  },

  reset: () => set({ ...initial(), autoFired: true }),
  setAuto: (v) => set({ auto: v }),
  setRunning: (v) => set({ running: v }),
}));

function compName(def: StationDef, key: string | undefined) {
  const c = COMPONENTS[def.equip].find((x) => x.key === key);
  return c ? c.name.toLowerCase() : 'condition index falling';
}

function topDefect(stationId: string, incidents: Record<string, IncidentRT>) {
  for (const inc of Object.values(incidents)) {
    const sc = SCENARIO_BY_ID[inc.id];
    if (sc.effects.some((e) => e.station === stationId)) {
      if (sc.origin === stationId) return sc.defect;
      return STATION_BY_ID[stationId].classes[1];
    }
  }
  return STATION_BY_ID[stationId].classes[1] ?? 'anomaly';
}
export { topDefect };

// ---------------------------------------------------------------------------
// Derived selectors
// ---------------------------------------------------------------------------

export function nodeState(r: StationRT): NodeState {
  if (r.status === 'alert') return 'alert';
  if (r.status === 'warn') return 'warn';
  if (r.risk) return 'risk';
  return 'ok';
}

/** Live readings for each component of a machine, derived from its health. */
export interface CompRT extends CompDef {
  value: number;
  sev: number; // 0 healthy … 1 failed
}
export function components(def: StationDef, r: StationRT): CompRT[] {
  const drop = clamp(r.meff / 0.3, 0, 1);
  return COMPONENTS[def.equip].map((c, i) => {
    const sev = clamp(c.key === r.mcomp ? drop : drop * 0.12 + Math.abs(r.hNoise) * 6 + ((i * 7 + def.id.charCodeAt(1)) % 5) * 0.012, 0, 1);
    return { ...c, sev, value: c.nom + (c.bad - c.nom) * sev };
  });
}

/** Availability × performance × quality, the usual way a plant scores a machine. */
export function oee(def: StationDef, r: StationRT) {
  const a = clamp(0.955 - r.meff * 0.75, 0.4, 1);
  const p = clamp(0.93 + (def.health - 0.965) - r.meff * 0.5 - r.effect * 0.12, 0.4, 1);
  const q = def.machineOnly ? 1 : clamp(1 - (1 - r.conf) * 0.8, 0.3, 1);
  return { a, p, q, oee: a * p * q };
}

export interface HallSummary {
  id: HallId;
  oee: number;
  health: number;
  faults: number;
  lost: number;
  qi: number;
  state: NodeState;
  alerts: number;
  warns: number;
  risks: number;
  forecasts: number;
  minConf: number;
}

export function hallSummary(id: HallId, st: Record<string, StationRT>): HallSummary {
  const list = stationsOf(id);
  let sum = 0;
  let alerts = 0;
  let warns = 0;
  let risks = 0;
  let forecasts = 0;
  let minConf = 1;
  let cams = 0;
  let o = 0;
  let h = 0;
  let faults = 0;
  let lostSum = 0;
  for (const d of list) {
    const r = st[d.id];
    if (!d.machineOnly) {
      sum += r.conf;
      cams++;
    }
    o += oee(d, r).oee;
    h += r.health;
    lostSum += r.lost;
    minConf = Math.min(minConf, r.conf);
    if (r.mstatus === 'fault') faults++;
    if (r.status === 'alert') alerts++;
    else if (r.status === 'warn' || r.mstatus !== 'ok') warns++;
    else if (r.risk) risks++;
    if (r.forecast != null) forecasts++;
  }
  const state: NodeState = alerts || faults ? 'alert' : warns ? 'warn' : risks ? 'risk' : 'ok';
  return { id, qi: cams ? sum / cams : 1, oee: o / list.length, health: h / list.length, faults, lost: lostSum, state, alerts, warns, risks, forecasts, minConf };
}

export function allHallSummaries(st: Record<string, StationRT>) {
  return Object.fromEntries(HALLS.map((h) => [h.id, hallSummary(h.id, st)])) as Record<HallId, HallSummary>;
}

/** SEK lost today across a set of stations (the whole plant by default). */
export function lostToday(st: Record<string, StationRT>, list: StationDef[] = STATIONS) {
  let v = 0;
  for (const d of list) v += st[d.id].lost;
  return v;
}

/** SEK saved through quality control today: flaws caught where they started, plus incidents stopped by an approved fix. */
export function savedToday(st: Record<string, StationRT>, avoided: number) {
  let v = avoided;
  for (const d of STATIONS) v += st[d.id].saved;
  return v;
}

export function plantOEE(st: Record<string, StationRT>) {
  let o = 0;
  let h = 0;
  for (const d of STATIONS) {
    o += oee(d, st[d.id]).oee;
    h += st[d.id].health;
  }
  return { oee: o / STATIONS.length, health: h / STATIONS.length };
}

export function activeIncidents(incidents: Record<string, IncidentRT>) {
  return Object.values(incidents)
    .filter((i) => i.resolvedAt == null)
    .map((i) => ({ inc: i, sc: SCENARIO_BY_ID[i.id] }));
}

export function incidentForStation(stationId: string, incidents: Record<string, IncidentRT>) {
  for (const inc of Object.values(incidents)) {
    if (inc.resolvedAt != null) continue;
    const sc = SCENARIO_BY_ID[inc.id];
    if (sc.origin === stationId || sc.effects.some((e) => e.station === stationId) || sc.machine.some((e) => e.station === stationId) || sc.steps.some((x) => x.node === stationId)) return sc;
  }
  return null;
}

export { SCENARIOS };

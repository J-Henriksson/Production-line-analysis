import { create } from 'zustand';
import {
  DOWNSTREAM, HALLS, STATIONS, STATION_BY_ID, stationsOf,
  type HallId, type StationDef,
} from '../data/plant';
import { SCENARIOS, SCENARIO_BY_ID, type Scenario } from '../data/scenarios';

export type Status = 'ok' | 'warn' | 'alert';
export type NodeState = Status | 'risk';

export const TICK = 0.5; // seconds per sim tick
export const HIST = 240; // samples kept (2 min)
const FORECAST_WINDOW = 28;
export const TIME_SCALE = 14; // sim-seconds per real second, for forecast ETAs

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
  threshold: number;
  st: Record<string, StationRT>;
  incidents: Record<string, IncidentRT>;
  alerts: AlertItem[];
  log: LogLine[];
  plantHist: number[];
  units: number;
  copq: number;
  avoided: number;
  support: number;
  auto: boolean;
  autoFired: boolean;
  running: boolean;
  tick: () => void;
  setThreshold: (v: number) => void;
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
    for (let i = 0; i < HIST; i++) {
      n = n * 0.86 + randn() * 0.0065;
      hist.push(clamp(s.baseline + n, 0.3, 0.996));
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
    };
  }
  return out;
}

function initPlantHist(st: Record<string, StationRT>) {
  const h: number[] = [];
  for (let i = 0; i < HIST; i++) {
    let sum = 0;
    for (const s of STATIONS) sum += st[s.id].hist[i];
    h.push(sum / STATIONS.length);
  }
  return h;
}

function effectFor(sc: Scenario, inc: IncidentRT, station: string, t: number) {
  let e = 0;
  for (const ef of sc.effects) {
    if (ef.station !== station) continue;
    const on = smooth(inc.start + ef.delay, inc.start + ef.delay + ef.ramp, t);
    const off = inc.resolvedAt == null ? 1 : 1 - smooth(inc.resolvedAt + ef.delay * 0.15, inc.resolvedAt + 7 + ef.delay * 0.25, t);
    e += ef.mag * on * off;
  }
  return e;
}

function nextStatus(prev: Status, c: number, thr: number): Status {
  const warnT = thr + 0.05;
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

/** Plant minutes elapsed for a span of sim seconds (the demo runs faster than the clock). */
export const plantMin = (simSeconds: number) => (simSeconds * TIME_SCALE) / 60;

export const camId = (s: StationDef) => `CAM-${s.hall}-${s.id.slice(1).padStart(2, '0')}`;

const initial = () => {
  const st = initStations();
  return {
    t: 0,
    clock0: Date.now(),
    threshold: 0.8,
    st,
    incidents: {} as Record<string, IncidentRT>,
    alerts: [
      { id: uid++, t: -620, clock: Date.now() - 620_000, kind: 'resolved' as const, station: 'F3', title: 'Palletizer PAL-1 recovered', body: 'Stack lean resolved after wrap tension reset.' },
      { id: uid++, t: -1460, clock: Date.now() - 1_460_000, kind: 'info' as const, station: 'B3', title: 'Model update deployed', body: '5-Axis Mill M3 probe v3.2 → v3.3 (shadow test passed).' },
    ],
    log: [] as LogLine[],
    plantHist: initPlantHist(st),
    units: 1842,
    copq: 184_300,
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
    const thr = s.threshold;
    const newAlerts: AlertItem[] = [];
    const st: Record<string, StationRT> = {};

    // Effects from incidents
    const effects: Record<string, number> = {};
    const targets: Record<string, number> = {};
    for (const inc of Object.values(s.incidents)) {
      const sc = SCENARIO_BY_ID[inc.id];
      for (const ef of sc.effects) {
        effects[ef.station] = (effects[ef.station] ?? 0) + effectFor(sc, inc, ef.station, t);
        if (inc.resolvedAt == null) targets[ef.station] = (targets[ef.station] ?? 0) + ef.mag;
      }
    }

    let sum = 0;
    for (const def of STATIONS) {
      const prev = s.st[def.id];
      const noise = prev.noise * 0.86 + randn() * 0.0065;
      const eff = effects[def.id] ?? 0;
      const jitter = eff > 0.04 ? randn() * 0.012 * Math.min(1, eff * 5) : 0;
      const conf = clamp(def.baseline - eff + noise + jitter, 0.3, 0.996);
      const hist = prev.hist.length >= HIST ? prev.hist.slice(1) : prev.hist.slice();
      hist.push(conf);
      const status = nextStatus(prev.status, conf, thr);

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
      const inspectedInc = (def.uph / 3600) * TICK * TIME_SCALE * 0.4;
      const defects = prev.defects + (Math.random() < pDef * inspectedInc ? 1 : 0);

      const hitAt = eff > 0.015 ? prev.hitAt ?? t : eff < 0.004 ? null : prev.hitAt;
      st[def.id] = { conf, noise, hist, status, risk: false, forecast, surprise, defects, inspected: prev.inspected + inspectedInc, effect: eff, hitAt };
      sum += conf;

      // transitions → alerts
      if (status === 'alert' && prev.status !== 'alert') {
        newAlerts.push({ id: uid++, t, clock, kind: 'critical', station: def.id, title: `${def.name} below threshold`, body: `Confidence ${conf.toFixed(3)} < ${thr.toFixed(2)} · ${topDefect(def.id, s.incidents)}` });
      } else if (status === 'warn' && prev.status === 'ok') {
        newAlerts.push({ id: uid++, t, clock, kind: 'warning', station: def.id, title: `${def.name} degrading`, body: `Confidence ${conf.toFixed(2)} inside warning band` });
      } else if (status === 'ok' && prev.status === 'alert') {
        newAlerts.push({ id: uid++, t, clock, kind: 'resolved', station: def.id, title: `${def.name} recovered`, body: `Confidence back to ${conf.toFixed(2)}` });
      }
      if (forecast != null && prev.forecast == null && status !== 'alert') {
        newAlerts.push({ id: uid++, t, clock, kind: 'prediction', station: def.id, title: `Predicted breach · ${def.name}`, body: `Trend crosses ${thr.toFixed(2)} in ~${forecast} min` });
      }
    }

    // Risk propagation downstream of alerting stations
    for (const def of STATIONS) {
      if (st[def.id].status !== 'alert') continue;
      for (const d of DOWNSTREAM[def.id]) {
        if (st[d] && st[d].status !== 'alert') st[d].risk = true;
      }
    }

    // Support cases surface as the detective links them
    let support = 3;
    for (const inc of Object.values(s.incidents)) {
      const sc = SCENARIO_BY_ID[inc.id];
      if (sc.supportCases) support += Math.round((sc.supportCases - 3) * smooth(inc.start + 14, inc.start + 34, t));
    }

    // Log lines
    const log = s.log.slice(-60);
    const picks = 3;
    for (let i = 0; i < picks; i++) {
      const alerting = STATIONS.filter((d) => st[d.id].status !== 'ok');
      const def = alerting.length && Math.random() < 0.45 ? alerting[Math.floor(Math.random() * alerting.length)] : STATIONS[Math.floor(Math.random() * STATIONS.length)];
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
    plantHist.push(sum / STATIONS.length);

    const totalUph = STATIONS.reduce((a, d) => a + d.uph, 0) / 6;
    const alertCount = STATIONS.filter((d) => st[d.id].status === 'alert').length;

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
      copq: s.copq + (alertCount * 38 + 1.6) * TICK * 4,
    });
  },

  setThreshold: (v) => set({ threshold: v }),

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

export interface HallSummary {
  id: HallId;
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
  for (const d of list) {
    const r = st[d.id];
    sum += r.conf;
    minConf = Math.min(minConf, r.conf);
    if (r.status === 'alert') alerts++;
    else if (r.status === 'warn') warns++;
    else if (r.risk) risks++;
    if (r.forecast != null) forecasts++;
  }
  const state: NodeState = alerts ? 'alert' : warns ? 'warn' : risks ? 'risk' : 'ok';
  return { id, qi: sum / list.length, state, alerts, warns, risks, forecasts, minConf };
}

export function allHallSummaries(st: Record<string, StationRT>) {
  return Object.fromEntries(HALLS.map((h) => [h.id, hallSummary(h.id, st)])) as Record<HallId, HallSummary>;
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
    if (sc.origin === stationId || sc.effects.some((e) => e.station === stationId) || sc.steps.some((x) => x.node === stationId)) return sc;
  }
  return null;
}

export { SCENARIOS };

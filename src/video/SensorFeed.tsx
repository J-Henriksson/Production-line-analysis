// What a station shows when it is not watched by a camera: the reading itself.
//   sensor    one measured value per part against its limits (hardness, leak rate, a dimension)
//   acoustic  a vibration spectrum per part, with the band the model listens to
//   manual    an inspector's samples: one part in twenty, pass or fail
// The reading follows the station's quality figure, so a drifting station drifts here too.

import { useEffect, useState } from 'react';
import { STATION_BY_ID, type StationDef } from '../data/plant';
import type { Method } from '../data/policy';
import { useSim } from '../sim/store';
import { useThr } from '../sim/policy';

interface Measure {
  name: string;
  unit: string;
  nominal: number;
  /** Change in the reading per unit of quality lost (negative: the reading falls as quality falls). */
  span: number;
  lo?: number;
  hi?: number;
  digits: number;
}

const BY_STATION: Record<string, Measure> = {
  A3: { name: 'Seal hardness (durometer)', unit: 'Shore A', nominal: 70.4, span: -28, lo: 67, hi: 73, digits: 1 },
};
const BY_EQUIP: Partial<Record<StationDef['equip'], Measure>> = {
  test: { name: 'Leak rate at 16 bar', unit: 'ml/min', nominal: 0.6, span: 8, hi: 2, digits: 2 },
  cmm: { name: 'Bore diameter deviation', unit: 'µm', nominal: 4, span: 120, lo: -25, hi: 25, digits: 0 },
  press: { name: 'Press force at seat', unit: 'kN', nominal: 12.4, span: -14, lo: 11, hi: 14, digits: 1 },
};
const FALLBACK: Measure = { name: 'Measured value, share of tolerance used', unit: '%', nominal: 28, span: 380, hi: 100, digits: 0 };
const ACOUSTIC: Measure = { name: 'Vibration RMS', unit: 'mm/s', nominal: 1.1, span: 10, hi: 2.8, digits: 2 };

const measureFor = (def: StationDef, method: Method) => (method === 'acoustic' ? ACOUSTIC : BY_STATION[def.id] ?? BY_EQUIP[def.equip] ?? FALLBACK);

export function SensorFeed({ stationId, method }: { stationId: string; method: Method }) {
  const def = STATION_BY_ID[stationId];
  const conf = useSim((s) => s.st[stationId].conf);
  const thr = useThr(stationId);
  const [jit, setJit] = useState(0);
  // a new part every couple of seconds: the reading moves a little with each one
  useEffect(() => {
    const t = setInterval(() => setJit((Math.random() - 0.5) * 2), 1400);
    return () => clearInterval(t);
  }, []);

  if (method === 'manual') return <Manual def={def} conf={conf} thr={thr} />;

  const m = measureFor(def, method);
  const lost = Math.max(0, def.baseline - conf);
  const noise = jit * Math.abs(m.span) * 0.004;
  const value = m.nominal + m.span * lost + noise;
  const out = (m.lo != null && value < m.lo) || (m.hi != null && value > m.hi) || conf < thr;
  // the scale: the limits with some room either side
  const lo = m.lo ?? Math.min(0, m.nominal - (m.hi! - m.nominal) * 0.5);
  const hi = m.hi ?? m.nominal + (m.nominal - lo) * 0.5;
  const pad = (hi - lo) * 0.25;
  const a = lo - pad;
  const b = hi + pad;
  const pos = (v: number) => `${Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100))}%`;

  return (
    <div className="sensor">
      <div className="sn-top">
        <h4>{m.name}</h4>
        <span>{method === 'acoustic' ? 'acoustic model · every part' : 'sensor rule · every part'}</span>
      </div>
      <div className={`sn-val ${out ? 'bad' : ''}`}>
        {value.toFixed(m.digits)}
        <small>{m.unit}</small>
      </div>
      <div className="sn-band">
        <div className="ok" style={{ left: pos(m.lo ?? a), right: `calc(100% - ${pos(m.hi ?? b)})` }} />
        <div className={`mk ${out ? 'bad' : ''}`} style={{ left: pos(value) }} />
      </div>
      <div className="sn-scale">
        <span>{m.lo != null ? `low limit ${m.lo}` : ''}</span>
        <span>nominal {m.nominal}</span>
        <span>{m.hi != null ? `high limit ${m.hi}` : ''}</span>
      </div>
      {method === 'acoustic' && <Spectrum lost={lost} jit={jit} />}
      <p className="sn-note">
        {method === 'acoustic'
          ? 'The model listens to each pump on the test stand and compares its spectrum with healthy pumps. It hears bearing noise and loose fits; it cannot see a surface flaw.'
          : 'One number per part, checked against its limits. It catches anything that moves this value, and nothing else: a part can pass here and still be wrong in a way this sensor does not measure.'}
      </p>
    </div>
  );
}

function Spectrum({ lost, jit }: { lost: number; jit: number }) {
  const bars = Array.from({ length: 32 }, (_, i) => {
    const base = 0.25 + 0.5 * Math.exp(-((i - 6) ** 2) / 18) + 0.12 * Math.sin(i * 1.7 + jit);
    const peak = lost * 4 * Math.exp(-((i - 21) ** 2) / 4); // the bearing band
    return { h: Math.min(1, Math.max(0.05, base + peak)), hot: i >= 19 && i <= 23 && peak > 0.15 };
  });
  return (
    <div className="sn-spec">
      {bars.map((x, i) => <i key={i} className={x.hot ? 'hot' : ''} style={{ height: `${x.h * 100}%` }} />)}
    </div>
  );
}

function Manual({ def, conf, thr }: { def: StationDef; conf: number; thr: number }) {
  const [samples, setSamples] = useState<boolean[]>(() => Array.from({ length: 10 }, () => true));
  useEffect(() => {
    const t = setInterval(() => {
      const bad = Math.random() < Math.max(0.01, (def.baseline - conf) * 3 + (1 - def.baseline));
      setSamples((s) => [...s.slice(1), !bad]);
    }, 2600);
    return () => clearInterval(t);
  }, [def, conf]);
  const pass = samples.filter(Boolean).length;
  return (
    <div className="sensor">
      <div className="sn-top">
        <h4>Inspector's samples</h4>
        <span>manual sampling · 1 part in 20</span>
      </div>
      <div className={`sn-val ${conf < thr ? 'bad' : ''}`}>
        {pass}/{samples.length}
        <small>passed, last 10 samples</small>
      </div>
      <div className="sn-samples">
        {samples.map((ok, i) => <i key={i} className={ok ? '' : 'bad'} />)}
      </div>
      <p className="sn-note">An inspector checks one part in twenty by hand. The nineteen in between are not checked here, so a flaw that comes and goes can pass between two samples.</p>
    </div>
  );
}

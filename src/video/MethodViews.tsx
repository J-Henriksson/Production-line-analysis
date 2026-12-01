// What a station shows when it is not watched by a camera. Each method is its own instrument:
//   sensor    a run chart: one reading per part, against its limits
//   acoustic  a spectrogram: one recording per part, with the band the model listens to
//   manual    the belt, with one part in twenty pulled off for the inspector
//   none      the parts going by unchecked, and where they are next looked at
// Every instrument steps when a part arrives on the line clock, so it keeps pace with the belt on
// the map. A reading follows the station's quality figure, so a drifting station drifts here too.
//
// MethodStage is the full instrument for the station sheet. MethodChart is the same drawing with
// no lettering, small enough to sit on the machine's card on the map.

import { useMemo, type ReactNode } from 'react';
import { STATION_BY_ID, directNeighbors, type StationDef } from '../data/plant';
import { METHOD_BY_ID, type Method, type Plan } from '../data/policy';
import { confAtUnit, flagShare, unitAt, unitRand, useUnit } from '../sim/line';
import { usePolicy } from '../sim/policy';
import { useSim, type StationRT } from '../sim/store';

export type Instrument = Exclude<Method, 'video' | 'image'>;

interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}

const W = 320;
const H = 180;
/** Where the drawing sits: under the lettering on the sheet, edge to edge on the map. */
const area = (compact: boolean) => (compact ? { x0: 10, x1: 310, y0: 12, y1: 168 } : { x0: 14, x1: 306, y0: 76, y1: 166 });

function Svg({ kind, compact, frame, children }: { kind: string; compact: boolean; frame?: Frame; children: ReactNode }) {
  const at = frame ? { x: frame.x, y: frame.y, width: frame.w, height: frame.h } : {};
  return (
    <svg {...at} viewBox={`0 0 ${W} ${H}`} className={`mv mv-${kind} ${compact ? 'compact' : ''}`} preserveAspectRatio="xMidYMid meet">
      {compact && <rect width={W} height={H} className="mv-bg" />}
      {children}
    </svg>
  );
}

/** The part at the station and the station as it stood when that part arrived: a reading belongs to a part, not to the clock. */
function useAtUnit(id: string) {
  const n = useUnit(id);
  return useMemo(() => ({ n, r: useSim.getState().st[id] }), [n, id]);
}

// ---------------------------------------------------------------------------
// Sensor rule: one measured value per part
// ---------------------------------------------------------------------------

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
const RMS: Measure = { name: 'Vibration RMS', unit: 'mm/s', nominal: 1.1, span: 10, hi: 2.8, digits: 2 };

const measureFor = (def: StationDef) => BY_STATION[def.id] ?? BY_EQUIP[def.equip] ?? FALLBACK;

interface Reading {
  n: number;
  v: number;
  out: boolean;
}

/** The last `count` parts' readings, oldest first. */
function readings(def: StationDef, m: Measure, r: StationRT, n: number, count: number): Reading[] {
  const tol = Math.min(m.hi != null ? Math.abs(m.hi - m.nominal) : Infinity, m.lo != null ? Math.abs(m.nominal - m.lo) : Infinity);
  const list: Reading[] = [];
  for (let back = count - 1; back >= 0; back--) {
    const lost = Math.max(0, def.baseline - confAtUnit(def.id, r, back));
    const v = m.nominal + m.span * lost + (unitRand(def.id, n - back, 3) - 0.5) * tol * 0.3;
    list.push({ n: n - back, v, out: (m.lo != null && v < m.lo) || (m.hi != null && v > m.hi) });
  }
  return list;
}

/** The scale of a measure: its limits with some room either side. */
function scaleOf(m: Measure) {
  const lo = m.lo ?? Math.min(0, m.nominal - (m.hi! - m.nominal) * 0.5);
  const hi = m.hi ?? m.nominal + (m.nominal - lo) * 0.5;
  const pad = (hi - lo) * 0.25;
  return { a: lo - pad, b: hi + pad };
}

function RunChart({ m, data, compact, frame }: { m: Measure; data: Reading[]; compact: boolean; frame?: Frame }) {
  const { x0, y0, y1, ...ar } = area(compact);
  const x1 = compact ? ar.x1 : ar.x1 - 46; // room for the limit lettering
  const { a, b } = scaleOf(m);
  const Y = (v: number) => y1 - ((Math.max(a, Math.min(b, v)) - a) / (b - a)) * (y1 - y0);
  const step = (x1 - x0) / Math.max(1, data.length - 1);
  const X = (i: number) => x0 + i * step;
  const s = compact ? 5 : 3.2;
  const last = data[data.length - 1];
  const fmt = (v: number) => v.toFixed(m.digits);
  return (
    <Svg kind="sensor" compact={compact} frame={frame}>
      <rect x={x0} y={Y(m.hi ?? b)} width={x1 - x0} height={Y(m.lo ?? a) - Y(m.hi ?? b)} className="mv-band" />
      <line x1={x0} x2={x1} y1={Y(m.nominal)} y2={Y(m.nominal)} className="mv-nom" />
      {m.hi != null && <line x1={x0} x2={x1} y1={Y(m.hi)} y2={Y(m.hi)} className="mv-lim" />}
      {m.lo != null && <line x1={x0} x2={x1} y1={Y(m.lo)} y2={Y(m.lo)} className="mv-lim" />}
      <polyline points={data.map((d, i) => `${X(i).toFixed(1)},${Y(d.v).toFixed(1)}`).join(' ')} className="mv-run" />
      {data.map((d, i) => (
        <rect key={d.n} x={X(i) - s / 2} y={Y(d.v) - s / 2} width={s} height={s} className={`mv-pt ${d.out ? 'bad' : ''}`} />
      ))}
      <circle cx={X(data.length - 1)} cy={Y(last.v)} r={s * 1.5} className={`mv-now ${last.out ? 'bad' : ''}`} />
      {!compact && (
        <g className="mv-t">
          {m.hi != null && <text x={x1 + 6} y={Y(m.hi) + 2}>high {fmt(m.hi)}</text>}
          <text x={x1 + 6} y={Y(m.nominal) + 2} className="dim">nominal {fmt(m.nominal)}</text>
          {m.lo != null && <text x={x1 + 6} y={Y(m.lo) + 2}>low {fmt(m.lo)}</text>}
          <text x={x0} y={y1 + 10} className="dim">last {data.length} parts, one reading each</text>
        </g>
      )}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Acoustic model: one recording per part
// ---------------------------------------------------------------------------

/** What the station handles, in a word. */
const nounOf = (def: StationDef) => (def.part === 'pump' ? 'pump' : 'part');

/** Where the bearing band sits on the frequency axis (0 low, 1 high). */
const BAND = 0.68;

/** Sound level of one part in one frequency bin, and whether that bin is the fault showing. */
function level(def: StationDef, n: number, x: number, bin: number, lost: number) {
  const hum = 0.72 * Math.exp(-((x - 0.13) ** 2) / 0.011); // running speed
  const harm = 0.42 * Math.exp(-((x - 0.29) ** 2) / 0.004) + 0.26 * Math.exp(-((x - 0.45) ** 2) / 0.003); // and its harmonics
  const floor = 0.07 + 0.11 * unitRand(def.id, n, 10 + bin);
  const fault = Math.min(1, lost * 5.5) * Math.exp(-((x - BAND) ** 2) / 0.006);
  return { v: Math.min(1, hum + harm + floor + fault), hot: fault > 0.2 && Math.abs(x - BAND) < 0.1 };
}

function Spectrogram({ def, r, n, compact, frame }: { def: StationDef; r: StationRT; n: number; compact: boolean; frame?: Frame }) {
  const { x0, y0, y1, ...ar } = area(compact);
  const cols = compact ? 14 : 30;
  const bins = compact ? 10 : 18;
  const x1 = compact ? ar.x1 : ar.x1 - 78; // room for this part's spectrum
  const cw = (x1 - x0) / cols;
  const ch = (y1 - y0) / bins;
  const cells: ReactNode[] = [];
  const now: { v: number; hot: boolean }[] = [];
  for (let c = 0; c < cols; c++) {
    const back = cols - 1 - c;
    const lost = Math.max(0, def.baseline - confAtUnit(def.id, r, back));
    for (let b = 0; b < bins; b++) {
      const l = level(def, n - back, b / (bins - 1), b, lost);
      if (back === 0) now.push(l);
      cells.push(<rect key={`${c}-${b}`} x={x0 + c * cw} y={y1 - (b + 1) * ch} width={cw - 0.6} height={ch - 0.6} className={l.hot ? 'hot' : ''} opacity={(0.06 + l.v * 0.9).toFixed(2)} />);
    }
  }
  const bandY = y1 - (BAND * (bins - 1) + 0.5) * ch;
  const noun = nounOf(def);
  const sx = x1 + 8;
  return (
    <Svg kind="acoustic" compact={compact} frame={frame}>
      <g className="mv-cells">{cells}</g>
      <rect x={x0 + (cols - 1) * cw - 0.6} y={y0 - 0.6} width={cw + 0.6} height={y1 - y0 + 0.6} className="mv-col" />
      {!compact && (
        <>
          <g className="mv-spec">
            <line x1={sx} x2={sx} y1={y0} y2={y1} className="mv-nom" />
            {now.map((l, b) => (
              <rect key={b} x={sx} y={y1 - (b + 1) * ch} width={Math.max(1, l.v * 34)} height={ch - 0.8} className={l.hot ? 'hot' : ''} />
            ))}
          </g>
          <path d={`M${sx + 40} ${bandY - ch * 1.6}h4v${ch * 3.2}h-4`} className="mv-brk" />
          <g className="mv-t">
            <text x={sx + 48} y={bandY - 1}>bearing</text>
            <text x={sx + 48} y={bandY + 6}>band</text>
            <text x={x0} y={y0 - 4} className="dim">8 kHz</text>
            <text x={x0} y={y1 + 10} className="dim">0 Hz · last {cols} {noun}s, one recording each</text>
            <text x={sx} y={y1 + 10} className="dim">this {noun}</text>
          </g>
        </>
      )}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Manual sampling: one part in twenty
// ---------------------------------------------------------------------------

const EVERY = 20;

/** Whether the inspector passes the sampled part `back` parts ago. */
const samplePasses = (def: StationDef, r: StationRT, n: number, back: number) => unitRand(def.id, n - back, 4) >= flagShare(def, confAtUnit(def.id, r, back));

function SampleBelt({ def, r, n, compact, frame }: { def: StationDef; r: StationRT; n: number; compact: boolean; frame?: Frame }) {
  const { x0, x1, y0, y1 } = area(compact);
  const marks = { ok: 'M-2.6 0.2l1.9 2 3.4-4.2', bad: 'M-2.4 -2.4l4.8 4.8M2.4 -2.4l-4.8 4.8' };
  if (compact) {
    // two rows of ten: the last twenty parts, the sampled one inked
    const cw = (x1 - x0) / 10;
    const s = cw * 0.62;
    return (
      <Svg kind="manual" compact frame={frame}>
        {Array.from({ length: EVERY }, (_, i) => {
          const back = EVERY - 1 - i;
          const sampled = (n - back) % EVERY === 0;
          const cx = x0 + ((i % 10) + 0.5) * cw;
          const cy = (y0 + y1) / 2 + (i < 10 ? -1 : 1) * cw * 0.55;
          const pass = sampled && samplePasses(def, r, n, back);
          return <rect key={n - back} x={cx - s / 2} y={cy - s / 2} width={s} height={s} className={sampled ? `mv-smp ${pass ? '' : 'bad'}` : 'mv-skip'} />;
        })}
      </Svg>
    );
  }
  const step = (x1 - x0) / EVERY;
  const s = step * 0.66;
  const beltY = y0 + 12;
  const benchY = beltY + 34;
  const chipY = y1 - 8;
  return (
    <Svg kind="manual" compact={false} frame={frame}>
      <line x1={x0} x2={x1} y1={beltY} y2={beltY} className="mv-belt" />
      {Array.from({ length: EVERY }, (_, i) => {
        const back = EVERY - 1 - i;
        const k = n - back;
        const cx = x0 + (i + 0.5) * step;
        if (k % EVERY !== 0) return <rect key={k} x={cx - s / 2} y={beltY - s / 2} width={s} height={s} className="mv-skip" />;
        const pass = samplePasses(def, r, n, back);
        return (
          <g key={k} className={`mv-smp ${pass ? '' : 'bad'}`}>
            <path d={`M${cx} ${beltY}V${benchY - s}`} className="mv-pull" />
            <rect x={cx - s} y={benchY - s} width={s * 2} height={s * 2} />
            <path d={pass ? marks.ok : marks.bad} transform={`translate(${cx},${benchY}) scale(1.5)`} className="mv-mark" />
            <text x={i > 11 ? cx - s - 5 : cx + s + 5} y={benchY + 2.4} textAnchor={i > 11 ? 'end' : 'start'} className="mv-t">part {k}: {pass ? 'passed by hand' : 'rejected by hand'}</text>
          </g>
        );
      })}
      <g className="mv-t">
        <text x={x0} y={beltY - 10} className="dim">last {EVERY} parts through · hollow = not checked</text>
        <text x={x0} y={chipY - 9} className="dim">last 10 samples</text>
      </g>
      {Array.from({ length: 10 }, (_, i) => {
        // the i-th most recent sampled part, oldest on the left
        const back = (n % EVERY) + (9 - i) * EVERY;
        return <rect key={n - back} x={x0 + i * 13} y={chipY - 4.5} width={10} height={9} className={`mv-chip ${samplePasses(def, r, n, back) ? '' : 'bad'}`} />;
      })}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Not inspected
// ---------------------------------------------------------------------------

/** The first station downstream that looks at the product at all, and how many stations on it is. */
export function nextCheck(id: string, plan: Plan): { def: StationDef; hops: number } | null {
  const seen = new Set([id]);
  let frontier = directNeighbors(id).down;
  for (let hops = 1; frontier.length; hops++) {
    const next: string[] = [];
    for (const node of frontier) {
      if (seen.has(node)) continue;
      seen.add(node);
      const d = STATION_BY_ID[node];
      if (!d) continue;
      if (!d.machineOnly && (plan[node]?.method ?? 'none') !== 'none') return { def: d, hops };
      next.push(...directNeighbors(node).down);
    }
    frontier = next;
  }
  return null;
}

function BlindBelt({ id, compact, frame }: { id: string; compact: boolean; frame?: Frame }) {
  const running = useSim((s) => s.running);
  const { x0, x1, y1 } = area(compact);
  // read once: the animation then keeps its own time, and pauses with the line
  const u = useMemo(() => unitAt(id), [id]);
  const slots = compact ? 5 : 9;
  const step = (x1 - x0) / slots;
  const s = step * (compact ? 0.42 : 0.3);
  const y = compact ? H * 0.72 : y1 - 26;
  // the parts ride past at the pace of the line, one slot per part
  const ride = u.rate > 0
    ? { animationName: 'mv-ride', animationDuration: `${(1 / u.rate).toFixed(2)}s`, animationTimingFunction: 'linear', animationDelay: `${(-u.f / u.rate).toFixed(2)}s`, animationIterationCount: 'infinite', animationPlayState: running ? 'running' : 'paused', ['--mv-step' as string]: `${step}px` }
    : undefined;
  const clip = `mv-clip-${id}${compact ? 'c' : ''}`;
  return (
    <Svg kind="none" compact={compact} frame={frame}>
      <defs>
        <pattern id={`mv-hatch-${id}`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="9" className="mv-hatch" />
        </pattern>
        <clipPath id={clip}><rect x={x0} y={y - step} width={x1 - x0} height={step * 2} /></clipPath>
      </defs>
      <rect width={W} height={H} fill={`url(#mv-hatch-${id})`} />
      <line x1={x0} x2={x1} y1={y} y2={y} className="mv-belt" />
      <g clipPath={`url(#${clip})`}>
        <g style={ride}>
          {Array.from({ length: slots + 1 }, (_, i) => (
            <rect key={i} x={x0 + (i - 0.5) * step - s / 2} y={y - s / 2} width={s} height={s} className="mv-skip" />
          ))}
        </g>
      </g>
      {compact && <path d={`M${W / 2} ${H * 0.34 - 24}a24 24 0 1 0 0.01 0M${W / 2 - 17} ${H * 0.34 - 17}l34 34`} className="mv-off" />}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// The two ways in: lettered for the sheet, bare for the map
// ---------------------------------------------------------------------------

/** The instrument alone, sized by `frame` when it sits inside the map's drawing. */
export function MethodChart({ id, method, frame }: { id: string; method: Instrument; frame?: Frame }) {
  const def = STATION_BY_ID[id];
  const { n, r } = useAtUnit(id);
  if (method === 'sensor') return <RunChart m={measureFor(def)} data={readings(def, measureFor(def), r, n, 14)} compact frame={frame} />;
  if (method === 'acoustic') return <Spectrogram def={def} r={r} n={n} compact frame={frame} />;
  if (method === 'manual') return <SampleBelt def={def} r={r} n={n} compact frame={frame} />;
  return <BlindBelt id={id} compact frame={frame} />;
}

function Stage({ title, sub, part, value, unit, verdict, bad, kind, children }: { title: string; sub: string; part?: number; value: ReactNode; unit: string; verdict?: string; bad?: boolean; kind: string; children: ReactNode }) {
  return (
    <div className={`mv-stage mv-stage-${kind} ${bad ? 'bad' : ''}`}>
      {children}
      <div className="mv-head">
        <h4>{title}</h4>
        <span>{sub}</span>
        {part != null && <span className="mono mv-part">part {part}</span>}
      </div>
      <div className="mv-read">
        <b className="mono">{value}</b>
        <small>{unit}</small>
        {verdict && <span className={`mv-verdict ${bad ? 'bad' : ''}`}>{verdict}</span>}
      </div>
    </div>
  );
}

/** The full instrument for one station, as its sheet shows it. */
export function MethodStage({ id, method }: { id: string; method: Instrument }) {
  const def = STATION_BY_ID[id];
  const { n, r } = useAtUnit(id);
  const plan = usePolicy((s) => s.plan);
  const passed = useSim((s) => Math.round(s.st[id].inspected));
  const sub = `${METHOD_BY_ID[method].label.toLowerCase()} · `;

  if (method === 'sensor') {
    const m = measureFor(def);
    const data = readings(def, m, r, n, 32);
    const last = data[data.length - 1];
    return (
      <Stage kind="sensor" title={m.name} sub={`${sub}every part`} part={n} value={last.v.toFixed(m.digits)} unit={m.unit} verdict={last.out ? 'outside its limits' : 'within limits'} bad={last.out}>
        <RunChart m={m} data={data} compact={false} />
      </Stage>
    );
  }
  if (method === 'acoustic') {
    const lost = Math.max(0, def.baseline - r.conf);
    const rms = RMS.nominal + RMS.span * lost + (unitRand(id, n, 3) - 0.5) * 0.16;
    const loud = lost * 5.5 > 0.2;
    return (
      <Stage kind="acoustic" title={`Sound of each ${nounOf(def)} as it runs`} sub={`${sub}every part`} part={n} value={rms.toFixed(RMS.digits)} unit={`${RMS.unit} RMS`} verdict={loud ? 'bearing band loud' : 'bearing band quiet'} bad={loud}>
        <Spectrogram def={def} r={r} n={n} compact={false} />
      </Stage>
    );
  }
  if (method === 'manual') {
    const since = n % EVERY;
    let pass = 0;
    for (let i = 0; i < 10; i++) if (samplePasses(def, r, n, since + i * EVERY)) pass++;
    return (
      <Stage kind="manual" title="Inspector's samples" sub={`${sub}1 part in ${EVERY}`} value={`${pass}/10`} unit="samples passed" verdict={since === 0 ? 'sampling this part' : `next sample in ${EVERY - since} parts`} bad={pass < 9}>
        <SampleBelt def={def} r={r} n={n} compact={false} />
      </Stage>
    );
  }
  const next = nextCheck(id, plan);
  return (
    <Stage kind="none" title="Nothing looks at the product here" sub="not inspected" value={passed.toLocaleString('sv-SE')} unit="parts through today, none checked">
      <BlindBelt id={id} compact={false} />
      <p className="mv-next">
        {next ? (
          <>A flaw that starts here is first looked for at <b>{next.def.name}</b>, {next.hops === 1 ? 'the next station' : `${next.hops} stations on`}, by its {METHOD_BY_ID[plan[next.def.id].method].label.toLowerCase()}.</>
        ) : (
          <>Nothing downstream inspects these parts either. A flaw that starts here is found by the customer.</>
        )}
      </p>
    </Stage>
  );
}

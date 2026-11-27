import { useState } from 'react';
import type { SpecFinding as Spec } from '../data/scenarios';
import { fmtSEK } from './Rail';

const W = 400;
const H = 150;
const PAD = { l: 34, r: 8, t: 14, b: 30 };

/**
 * "The spec was wrong": downstream failure rate binned by an incoming measurement, with the
 * current and proposed limits. Offline data today; on Databricks the bins come from `spec.sql`.
 */
export function SpecFinding({ spec }: { spec: Spec }) {
  const [hover, setHover] = useState<number | null>(null);
  const [showSql, setShowSql] = useState(false);
  const n = spec.bins.length;
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const max = Math.ceil(Math.max(...spec.bins.map((b) => b.rate)) * 20) / 20; // round up to 5 %
  const bw = iw / n;
  const xOf = (i: number) => PAD.l + i * bw;
  const yOf = (r: number) => PAD.t + ih - (r / max) * ih;
  const ticks = Array.from({ length: Math.round(max / 0.05) + 1 }, (_, i) => i * 0.05);
  // bins the proposed limit would reject
  const cut = spec.bins.findIndex((b) => b.x >= spec.proposed.lo);
  const below = spec.bins.filter((b) => b.x < spec.proposed.lo);
  const belowRate = below.reduce((a, b) => a + b.rate * b.units, 0) / below.reduce((a, b) => a + b.units, 0);
  const h = hover != null ? spec.bins[hover] : null;

  return (
    <section className="specf">
      <header className="sec-h"><h3>Prevent it next time</h3><span>{spec.window} of {spec.lotsTotal} lots</span></header>
      <p className="spec-lead">
        Every lot passed incoming QC. The data says the limit is in the wrong place: units with seals under <b>{spec.proposed.lo} {spec.unit}</b> fail the leak test <b className="mono">{spec.lift}×</b> more often, while still inside {spec.current.label}.
      </p>
      <div className="spec-chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${spec.failure} by ${spec.measure}`} onMouseLeave={() => setHover(null)}>
          {/* rejected-by-proposal region */}
          {cut > 0 && <rect className="spec-reject" x={xOf(0)} y={PAD.t} width={cut * bw} height={ih} />}
          {ticks.map((t) => (
            <g key={t}>
              <line className="spec-grid" x1={PAD.l} x2={W - PAD.r} y1={yOf(t)} y2={yOf(t)} />
              <text className="spec-ax" x={PAD.l - 6} y={yOf(t) + 3} textAnchor="end">{Math.round(t * 100)}%</text>
            </g>
          ))}
          {spec.bins.map((b, i) => {
            const bad = b.x < spec.proposed.lo;
            const x = xOf(i) + 3;
            const w = bw - 6;
            const y = yOf(b.rate);
            const hgt = PAD.t + ih - y;
            return (
              <g key={b.x} onMouseEnter={() => setHover(i)}>
                <rect x={xOf(i)} y={PAD.t} width={bw} height={ih + PAD.b} fill="transparent" />
                <path className={`spec-bar ${bad ? 'bad' : ''} ${hover === i ? 'on' : ''}`} d={`M${x},${PAD.t + ih} V${y + 4} q0,-4 4,-4 h${w - 8} q4,0 4,4 V${PAD.t + ih} Z`} />
                {hgt > 0 && bad && <text className="spec-val" x={x + w / 2} y={y - 4} textAnchor="middle">{(b.rate * 100).toFixed(1)}%</text>}
                <text className="spec-ax" x={x + w / 2} y={H - PAD.b + 13} textAnchor="middle">{b.x}</text>
              </g>
            );
          })}
          <line className="spec-base" x1={PAD.l} x2={W - PAD.r} y1={yOf(spec.baseline)} y2={yOf(spec.baseline)} />
          <text className="spec-ax" x={W - PAD.r} y={yOf(spec.baseline) - 4} textAnchor="end">all units {(spec.baseline * 100).toFixed(1)}%</text>
          <text className="spec-ax" x={PAD.l + iw / 2} y={H - 3} textAnchor="middle">{spec.measure}, {spec.unit} · current spec {spec.current.label}</text>
        </svg>
        <div className="spec-tip mono" aria-live="polite">
          {h ? `${h.x} ${spec.unit}: ${(h.rate * 100).toFixed(1)}% fail · ${h.units.toLocaleString('sv-SE')} units` : `Hover a bar · shaded = rejected under the proposed limit`}
        </div>
      </div>
      <dl className="figs three spec-figs">
        <div><dt>Proposed limit</dt><dd className="mono sm">{spec.proposed.label}</dd><small>was {spec.current.label}</small></div>
        <div><dt>Lots it rejects</dt><dd className="mono">{spec.lotsRejected.length}/{spec.lotsTotal}</dd><small className="mono specf-lots">{spec.lotsRejected.map((l) => l.replace('-', '\u2011')).join(', ')}</small></div>
        <div className="lead good"><dt>Avoided, these lots</dt><dd className="mono">SEK {fmtSEK(spec.avoided)}</dd><small>for SEK {fmtSEK(spec.rejectCost)} of seals sent back</small></div>
      </dl>
      <p className="spec-note">
        Units under {spec.proposed.lo} fail {(belowRate * 100).toFixed(1)}% of the time. The lots it would have rejected are the same three behind the field complaints. Included in the actions as a spec-change proposal to Quality engineering.
      </p>
      <button className="ag-sql-t" onClick={() => setShowSql((v) => !v)}>{showSql ? 'Hide' : 'Show'} query</button>
      {showSql && <pre className="spec-sql mono">{spec.sql}</pre>}
    </section>
  );
}

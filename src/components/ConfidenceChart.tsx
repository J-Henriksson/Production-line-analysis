import { useId } from 'react';
import { TICK, TIME_SCALE, confSlope } from '../sim/store';

export function ConfidenceChart({ data, threshold, forecast }: { data: number[]; threshold: number; forecast: number | null }) {
  const id = useId().replace(/:/g, '');
  const W = 520;
  const H = 150;
  const padL = 30;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const min = 0.5;
  const max = 1;
  const n = data.length;
  const futureN = 56;
  const totalN = n + futureN;
  const sx = (i: number) => padL + (i / (totalN - 1)) * (W - padL - padR);
  const sy = (v: number) => padT + (1 - (Math.max(min, Math.min(max, v)) - min) / (max - min)) * (H - padT - padB);
  const line = data.map((v, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join('');
  const ty = sy(threshold);
  const span = Math.round((n * TICK * TIME_SCALE) / 60);

  let proj: { d: string; x: number; y: number } | null = null;
  if (forecast != null) {
    const sl = confSlope(data) * TICK;
    const last = data[n - 1];
    const steps = Math.min(futureN - 1, Math.max(1, Math.ceil((last - threshold) / -sl)));
    const end = last + sl * steps;
    proj = { d: `M${sx(n - 1)},${sy(last)}L${sx(n - 1 + steps)},${sy(end)}`, x: sx(n - 1 + steps), y: sy(end) };
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart">
      <defs>
        <clipPath id={`lo${id}`}><rect x={0} y={ty} width={W} height={H} /></clipPath>
        <clipPath id={`hi${id}`}><rect x={0} y={0} width={W} height={ty} /></clipPath>
      </defs>
      {[0.5, 0.6, 0.7, 0.8, 0.9, 1].map((v) => (
        <g key={v}>
          <line x1={padL} x2={W - padR} y1={sy(v)} y2={sy(v)} className="ch-grid" />
          <text x={padL - 7} y={sy(v) + 3} textAnchor="end" className="ch-axis">{v.toFixed(1)}</text>
        </g>
      ))}
      <rect x={sx(n - 1)} y={padT} width={W - padR - sx(n - 1)} height={H - padT - padB} className="ch-future" />
      <text x={sx(0)} y={H - 6} className="ch-axis">−{span} min</text>
      <text x={sx(n - 1)} y={H - 6} textAnchor="middle" className="ch-axis">now</text>
      <text x={W - padR} y={H - 6} textAnchor="end" className="ch-axis">forecast</text>
      <line x1={padL} x2={W - padR} y1={ty} y2={ty} className="ch-thr" />
      <text x={padL + 4} y={ty + 11} className="ch-thr-l">alert below {threshold.toFixed(2)}</text>
      <path d={line} className="ch-line" clipPath={`url(#hi${id})`} />
      <path d={line} className="ch-line bad" clipPath={`url(#lo${id})`} />
      {proj && (
        <g className="ch-proj">
          <path d={proj.d} />
          <circle cx={proj.x} cy={proj.y} r={3.5} />
          <text x={proj.x + 7} y={proj.y - 6}>~{forecast} min</text>
        </g>
      )}
      <circle cx={sx(n - 1)} cy={sy(data[n - 1])} r={3} className={`ch-head ${data[n - 1] < threshold ? 'bad' : ''}`} />
    </svg>
  );
}

const INK: Record<string, string> = {
  ok: 'var(--ink)',
  warn: 'var(--red)',
  alert: 'var(--red)',
  risk: 'var(--amber-ink)',
};

export function Sparkline({
  data, threshold, width = 120, height = 32, state = 'ok', min = 0.55, max = 1,
}: { data: number[]; threshold?: number; width?: number; height?: number; state?: string; min?: number; max?: number }) {
  const n = data.length;
  if (n < 2) return <svg width={width} height={height} />;
  const sx = (i: number) => (i / (n - 1)) * (width - 4);
  const sy = (v: number) => height - 2 - ((Math.max(min, Math.min(max, v)) - min) / (max - min)) * (height - 4);
  const line = data.map((v, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join('');
  const c = INK[state] ?? INK.ok;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="spark">
      {threshold != null && <line x1={0} x2={width} y1={sy(threshold)} y2={sy(threshold)} stroke="var(--red)" strokeDasharray="2 3" strokeWidth={1} />}
      <path d={line} fill="none" stroke={c} strokeWidth={1.25} strokeLinejoin="round" />
      <circle cx={sx(n - 1)} cy={sy(data[n - 1])} r={2.2} fill={c} />
    </svg>
  );
}

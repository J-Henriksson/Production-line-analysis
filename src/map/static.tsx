// Static (memoised) drawing layers: sheet, site, hall floors, equipment footprints.
import { memo } from 'react';
import { CAMS, HALLS, HALL_BY_ID, ORG, SITE_RECT, STATIONS, type StationDef } from '../data/plant';
import { camera } from './camera';
import { useCameraCount, useInspectedCount } from '../sim/policy';

export const Defs = memo(function Defs() {
  return (
    <defs>
      <pattern id="hatch-exposed" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="7" stroke="var(--amber)" strokeWidth="2.2" />
      </pattern>
      <pattern id="hatch-apron" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="9" stroke="var(--rule)" strokeWidth="2" />
      </pattern>
    </defs>
  );
});

// drafting grid: 20 m squares across the sheet, 5 m squares inside the fence
const GRID = [
  ...Array.from({ length: 26 }, (_, i) => `M${-2200 + i * 200} -600V2000`),
  ...Array.from({ length: 14 }, (_, i) => `M-2200 ${-600 + i * 200}H2800`),
].join('');
const FINE = [
  ...Array.from({ length: Math.floor(SITE_RECT.w / 50) }, (_, i) => `M${SITE_RECT.x + (i + 1) * 50} ${SITE_RECT.y}v${SITE_RECT.h}`),
  ...Array.from({ length: Math.floor(SITE_RECT.h / 50) }, (_, i) => `M${SITE_RECT.x} ${SITE_RECT.y + (i + 1) * 50}h${SITE_RECT.w}`),
].join('');

export const Ground = memo(function Ground() {
  const cov = { cameras: useCameraCount(), inspected: useInspectedCount() };
  const s = SITE_RECT;
  return (
    <g className="ground">
      <rect x={-3000} y={-3000} width={8500} height={7500} className="g-page" />
      <path d={GRID} className="g-grid" />
      <rect x={s.x} y={s.y} width={s.w} height={s.h} className="g-site" />
      <path d={FINE} className="g-grid fine" />
      <rect x={s.x} y={s.y} width={s.w} height={s.h} className="g-bound" />

      {/* drawing furniture */}
      <g className="scr g-title" style={{ transform: `translate(${s.x}px, ${s.y + s.h}px) scale(var(--ik))` }}>
        <text x={0} y={20} className="g-t1">{ORG.company} · {ORG.site}</text>
        <text x={0} y={35} className="g-t2">Process plan · {HALLS.length} halls · {STATIONS.length} machines · {cov.cameras} cameras</text>
      </g>
      <g className="g-scale" transform={`translate(${s.x + s.w - 260},${s.y + s.h + 22})`}>
        <path d="M0 0H200M0 -5V5M100 -3V3M200 -5V5" />
        <g className="scr" style={{ transform: 'translate(100px, 0px) scale(var(--ik))' }}>
          <text y={15} textAnchor="middle">20 m</text>
        </g>
      </g>
      <g className="g-north scr" style={{ transform: `translate(${s.x + s.w - 14}px, ${s.y + s.h + 22}px) scale(var(--ik))` }}>
        <path d="M0 -9L4.5 6 0 3 -4.5 6Z" />
        <text x={0} y={19} textAnchor="middle">N</text>
      </g>
    </g>
  );
});

export const HallFloors = memo(function HallFloors() {
  return (
    <g>
      {HALLS.map((h) => (
        <g key={h.id} className="hall-group" data-hall={h.id}>
          <rect
            x={h.x} y={h.y} width={h.w} height={h.h} className="hall-floor"
            onClick={() => {
              if (camera.wasDrag() || camera.lod > 0.5) return;
              camera.fitHall(h.id);
            }}
          />
        </g>
      ))}
    </g>
  );
});

function EquipShape({ s }: { s: StationDef }) {
  const { fw, fh } = s;
  const x = -fw / 2;
  const y = -fh / 2;
  const base = <rect x={x} y={y} width={fw} height={fh} className="eq-base" />;
  switch (s.equip) {
    case 'cnc':
    case 'mill':
      return (
        <>
          {base}
          <rect x={x + 6} y={y + 6} width={fw - 12} height={fh - 12} className="eq-line" />
          <circle cx={x + fw * 0.28} cy={0} r={fh * 0.22} className="eq-line" />
          <rect x={x + fw * 0.5} y={-3} width={fw * 0.36} height={6} className="eq-line" />
          {s.equip === 'mill' && <rect x={x + fw * 0.62} y={y + 10} width={fw * 0.24} height={fh - 20} className="eq-line" />}
        </>
      );
    case 'press':
      return (
        <>
          {base}
          <rect x={x + 8} y={y + 8} width={fw - 16} height={fh - 16} className="eq-line" />
          <path d={`M${x + 8} ${y + 8}L${x + fw - 8} ${y + fh - 8}M${x + fw - 8} ${y + 8}L${x + 8} ${y + fh - 8}`} className="eq-line" />
        </>
      );
    case 'robot': {
      const r = Math.min(fw, fh) / 2 - 4;
      return (
        <>
          <rect x={x} y={y} width={fw} height={fh} className="eq-base eq-cell" />
          <circle r={r} className="eq-line eq-reach" />
          <path d={`M0 0 L${r * 0.55} ${-r * 0.45} L${r * 0.85} ${-r * 0.05}`} className="eq-line eq-arm" />
        </>
      );
    }
    case 'oven':
      return (
        <>
          {base}
          <path d={Array.from({ length: Math.floor(fw / 12) }, (_, i) => `M${x + 8 + i * 12} ${y + 8} l6 ${fh / 2 - 8} l-6 ${fh / 2 - 8}`).join(' ')} className="eq-line" />
        </>
      );
    case 'booth':
      return (
        <>
          {base}
          <rect x={x + 5} y={y + 5} width={fw - 10} height={fh - 10} className="eq-line eq-reach" />
        </>
      );
    case 'wash':
      return (
        <>
          {base}
          <path d={[0.3, 0.5, 0.7].map((f) => `M${x + 8} ${y + fh * f} q${fw / 8} -6 ${fw / 4} 0 t${fw / 4} 0 t${fw / 4} 0`).join(' ')} className="eq-line" />
        </>
      );
    case 'dock':
      return (
        <>
          {base}
          <rect x={x + 12} y={y + 10} width={fw - 24} height={fh - 20} className="eq-line" />
          <path d={Array.from({ length: 4 }, (_, i) => `M${x} ${y + 14 + i * ((fh - 20) / 4)} v${(fh - 20) / 4 - 10}`).join(' ')} className="eq-line eq-heavy" />
        </>
      );
    case 'pallet':
      return (
        <>
          {base}
          {[0, 1, 2].map((i) =>
            [0, 1, 2].map((j) => (
              <rect key={`${i}${j}`} x={x + 10 + i * ((fw - 20) / 3)} y={y + 10 + j * ((fh - 20) / 3)} width={(fw - 20) / 3 - 4} height={(fh - 20) / 3 - 4} className="eq-line" />
            )),
          )}
        </>
      );
    case 'test':
    case 'cmm':
      return (
        <>
          {base}
          <rect x={x + 7} y={y + 7} width={fw - 14} height={fh - 14} className="eq-line" />
          <line x1={x + 7} y1={0} x2={x + fw - 7} y2={0} className="eq-line" />
        </>
      );
    case 'util':
      return (
        <>
          {base}
          <circle cx={x + fw * 0.3} cy={0} r={fh * 0.3} className="eq-line" />
          <circle cx={x + fw * 0.7} cy={0} r={fh * 0.3} className="eq-line" />
          <path d={`M${x + fw * 0.3} ${-fh * 0.3}V${y + 4}H${x + fw * 0.7}V${-fh * 0.3}`} className="eq-line" />
        </>
      );
    default:
      return (
        <>
          {base}
          <rect x={x + 6} y={y + 6} width={fw - 12} height={fh - 12} className="eq-line" />
        </>
      );
  }
}

export const Equipment = memo(function Equipment() {
  return (
    <g className="equip-layer">
      {HALLS.map((h) => (
        <g key={h.id} className="hall-group" data-hall={h.id}>
          {STATIONS.filter((s) => s.hall === h.id).map((s) => {
            const hh = HALL_BY_ID[s.hall];
            return (
              <g key={s.id} transform={`translate(${hh.x + s.x},${hh.y + s.y})`}>
                <EquipShape s={s} />
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
});

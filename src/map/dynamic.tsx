// Live drawing layers driven by the simulation store.
import { memo, useMemo, type ReactNode } from 'react';
import {
  DOWNSTREAM, EXTERNALS, FLOWS, HALLS, HALL_BY_ID, LINKS, PORT_BY_ID, STATIONS, STATION_BY_ID,
  flowPoints, linkPoints, polyLength, roundedPath, worldPos,
  type HallId, type Pt, type StationDef,
} from '../data/plant';
import { allHallSummaries, activeIncidents, nodeState, useSim, type NodeState, type StationRT } from '../sim/store';
import { isHit, pathBetween, stepFrom, stepStates } from '../sim/ripple';
import { useUI } from '../sim/ui';
import { camera } from './camera';

export const DRAWER_W = 560;

type EdgeState = 'ok' | 'risk' | 'alert';
const RANK: Record<EdgeState, number> = { ok: 0, risk: 1, alert: 2 };

function outStates(st: Record<string, StationRT>) {
  const out: Record<string, EdgeState> = {};
  for (const s of STATIONS) {
    const r = st[s.id];
    out[s.id] = r.status === 'alert' ? 'alert' : r.risk ? 'risk' : 'ok';
  }
  const edges = [...FLOWS, ...LINKS];
  for (let pass = 0; pass < 5; pass++) {
    for (const e of edges) {
      if (e.rework || STATION_BY_ID[e.to]) continue;
      const a = out[e.from] ?? 'ok';
      const b = out[e.to] ?? 'ok';
      if (RANK[a] > RANK[b]) out[e.to] = a;
    }
  }
  return out;
}

export function useOutStates() {
  const st = useSim((s) => s.st);
  return useMemo(() => outStates(st), [st]);
}

/** Everything a hovered station feeds, so its reach can be drawn on the plan. */
function useHoverReach() {
  const id = useUI((s) => s.hover?.id ?? null);
  return useMemo(() => (id && DOWNSTREAM[id] ? { id, set: DOWNSTREAM[id] } : null), [id]);
}

export function selectStation(id: string) {
  const ui = useUI.getState();
  if (ui.page !== 'plant') ui.setPage('plant');
  ui.setHover(null);
  ui.select(id);
  camera.setInset(DRAWER_W);
  const p = worldPos(id);
  camera.focusPoint(p.x, p.y);
}

/** A group whose inner units are screen pixels, anchored at a world point. */
export function Scr({ x, y, className, children, onClick }: { x: number; y: number; className?: string; children: ReactNode; onClick?: (e: React.MouseEvent) => void }) {
  return (
    <g className={`scr ${className ?? ''}`} style={{ transform: `translate(${x}px, ${y}px) scale(var(--ik))` }} onClick={onClick}>
      {children}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Conveyors and inter-hall links
// ---------------------------------------------------------------------------

interface EdgeProps {
  id: string;
  pts: Pt[];
  state: EdgeState;
  big?: boolean;
  rework?: boolean;
  reach?: boolean;
}

const Edge = memo(function Edge({ id, pts, state, big, rework, reach }: EdgeProps) {
  const d = roundedPath(pts, big ? 14 : 8);
  const len = polyLength(pts);
  const dur = Math.max(1.8, len / (big ? 54 : 34));
  const n = Math.max(1, Math.round(len / (big ? 70 : 52)));
  const pid = `p-${id}`;
  const pw = big ? 8 : 5.5;
  const ph = big ? 5 : 3.6;
  return (
    <g className={`edge e-${state} ${big ? 'big' : ''} ${rework ? 'rework' : ''} ${reach ? 'rc' : ''}`}>
      <path d={d} className="belt" />
      <path d={d} id={pid} className="line" />
      {!rework || state !== 'ok'
        ? Array.from({ length: n }, (_, i) => (
            <rect key={`${state}-${i}`} x={-pw / 2} y={-ph / 2} width={pw} height={ph} className={`part ${state !== 'ok' && i % 2 === 0 ? 'bad' : ''}`}>
              <animateMotion dur={`${dur.toFixed(2)}s`} begin={`${(-(i * dur) / n).toFixed(2)}s`} repeatCount="indefinite" rotate="auto">
                <mpath href={`#${pid}`} />
              </animateMotion>
            </rect>
          ))
        : null}
    </g>
  );
});

export function FlowsLayer() {
  const out = useOutStates();
  const hv = useHoverReach();
  return (
    <g>
      {HALLS.map((h) => (
        <g key={h.id} className="hall-group" data-hall={h.id}>
          {FLOWS.filter((f) => (STATION_BY_ID[f.from]?.hall ?? PORT_BY_ID[f.from]?.hall) === h.id).map((f, i) => (
            <Edge key={`${f.from}-${f.to}-${i}`} id={`${f.from}-${f.to}`.replace(/\./g, '_')} pts={flowPoints(f)} state={out[f.from] ?? 'ok'} rework={f.rework} reach={!!hv && !f.rework && (f.from === hv.id || hv.set.has(f.from))} />
          ))}
        </g>
      ))}
    </g>
  );
}

export function LinksLayer() {
  const out = useOutStates();
  const hv = useHoverReach();
  return (
    <g>
      {LINKS.map((l) => {
        const state = out[l.from] ?? 'ok';
        return (
          <g key={l.id}>
            <Edge id={`L-${l.id}`} pts={linkPoints(l)} state={state} big rework={l.rework} reach={!!hv && !l.rework && hv.set.has(l.from)} />
            {l.labelAt && (
              <Scr x={l.labelAt[0]} y={l.labelAt[1]} className={`link-label lod-p e-${state}`}>
                <text textAnchor="middle" y={3}>{l.label}</text>
              </Scr>
            )}
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Stations
// ---------------------------------------------------------------------------

const R = 13;

const StationNode = memo(function StationNode({ def, conf, state, forecast, selected, reach }: { def: StationDef; conf: number; state: NodeState; forecast: number | null; selected: boolean; reach: boolean }) {
  const h = HALL_BY_ID[def.hall];
  const x = h.x + def.x;
  const y = h.y + def.y;
  const lp = def.label ?? 'bottom';
  let lx = 0;
  let ly = def.fh / 2 + 9;
  let anchor: 'middle' | 'start' | 'end' = 'middle';
  let dy = 10;
  if (lp === 'top') {
    ly = -def.fh / 2 - 9;
    dy = -17;
  }
  if (lp === 'left') {
    lx = -def.fw / 2 - 8;
    ly = 0;
    dy = -2;
    anchor = 'end';
  }
  if (lp === 'right') {
    lx = def.fw / 2 + 8;
    ly = 0;
    dy = -2;
    anchor = 'start';
  }
  return (
    <g
      className={`stn st-${state} ${selected ? 'selected' : ''} ${reach ? 'rc' : ''}`}
      onClick={(e) => {
        if (camera.wasDrag()) return;
        e.stopPropagation();
        selectStation(def.id);
      }}
      onPointerEnter={(e) => useUI.getState().setHover({ id: def.id, x: e.clientX, y: e.clientY })}
      onPointerLeave={() => useUI.getState().setHover(null)}
    >
      <g className="mk" style={{ transform: `translate(${x}px, ${y}px) scale(var(--ms))` }}>
        <circle r={R + 12} className="hit" />
        {state === 'alert' && <circle r={R} className="ping" />}
        <circle r={R} className="body" />
        {state === 'alert' ? <path d="M-4.5 -4.5L4.5 4.5M4.5 -4.5L-4.5 4.5" className="cross" /> : <circle r={3.4} className="pip" />}
        {selected && <path d={`M${-R - 9} ${-R - 2}v-7h7M${R + 9} ${-R - 2}v-7h-7M${-R - 9} ${R + 2}v7h7M${R + 9} ${R + 2}v7h-7`} className="sel" />}
      </g>
      {forecast != null && (
        <Scr x={x} y={y} className="fc-chip">
          <rect x={11} y={8} width={46} height={16} />
          <text x={34} y={19.5} textAnchor="middle">{forecast} min</text>
        </Scr>
      )}
      <Scr x={x + lx} y={y + ly} className="stn-label lod-f">
        <text y={dy} textAnchor={anchor} className="n">{def.name}</text>
        <text y={dy + 13} textAnchor={anchor} className="m">
          <tspan className="c">{conf.toFixed(3)}</tspan>
          <tspan dx={5}>{def.code}</tspan>
        </text>
      </Scr>
    </g>
  );
});

export function StationsLayer() {
  const st = useSim((s) => s.st);
  const selected = useUI((s) => s.selected);
  const hv = useHoverReach();
  return (
    <g>
      {HALLS.map((h) => (
        <g key={h.id} className="hall-group" data-hall={h.id}>
          {STATIONS.filter((s) => s.hall === h.id).map((def) => {
            const r = st[def.id];
            return <StationNode key={def.id} def={def} conf={r.conf} state={nodeState(r)} forecast={r.forecast} selected={selected === def.id} reach={!!hv && (hv.id === def.id || hv.set.has(def.id))} />;
          })}
        </g>
      ))}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Ports: where a hall hands over to the next one (floor level only)
// ---------------------------------------------------------------------------

export function PortsLayer() {
  return (
    <g className="lod-f">
      {HALLS.map((h) => (
        <g key={h.id} className="hall-group ports" data-hall={h.id}>
          {h.ports.map((p) => {
            const x = h.x + p.x;
            const y = h.y + p.y;
            const peer = p.peer === 'SUP' ? 'Suppliers' : p.peer === 'CUST' ? 'Customers' : `Hall ${p.peer} · ${HALL_BY_ID[p.peer].short}`;
            const text = p.dir === 'in' ? `from ${peer}` : `to ${peer}`;
            const side = p.side;
            const tx = side === 'l' ? -10 : side === 'r' ? 10 : 9;
            const ty = side === 't' || side === 'b' ? 17 : -9;
            const anchor = side === 'l' ? 'end' : 'start';
            const onClick = (e: React.MouseEvent) => {
              e.stopPropagation();
              if (camera.wasDrag()) return;
              if (p.peer === 'CUST') useUI.getState().setSupport(true);
              else if (p.peer === 'SUP') camera.fitPlant();
              else camera.fitHall(p.peer);
            };
            return (
              <Scr key={p.id} x={x} y={y} className="port" onClick={onClick}>
                <rect x={-4} y={-4} width={8} height={8} />
                <text x={tx} y={ty} textAnchor={anchor}>{text}</text>
              </Scr>
            );
          })}
        </g>
      ))}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Hall headers and outlines
// ---------------------------------------------------------------------------

export function HallLayer() {
  const st = useSim((s) => s.st);
  const sums = useMemo(() => allHallSummaries(st), [st]);
  const focus = useUI((s) => s.focusHall);
  return (
    <g>
      {HALLS.map((h) => {
        const s = sums[h.id];
        const note = s.alerts > 0 ? `${s.alerts} in breach` : s.warns > 0 ? `${s.warns} degrading` : s.risks > 0 ? `${s.risks} exposed` : s.forecasts > 0 ? 'breach predicted' : '';
        const tone = s.alerts || s.warns ? 'alert' : s.risks ? 'risk' : s.forecasts ? 'fc' : 'ok';
        const go = (e: React.MouseEvent) => {
          if (camera.wasDrag()) return;
          e.stopPropagation();
          camera.fitHall(h.id);
        };
        return (
          <g key={h.id} className={`hall-head st-${s.state} t-${tone} ${focus === h.id ? 'focus' : ''}`}>
            {s.state === 'risk' && <rect x={h.x} y={h.y} width={h.w} height={h.h} className="hall-expo" />}
            <rect x={h.x} y={h.y} width={h.w} height={h.h} className="hall-outline" />
            <Scr x={h.x} y={h.y} className="hh-l" onClick={go}>
              <rect x={0} y={-27} width={20} height={20} className="hh-box" />
              <text x={10} y={-12} textAnchor="middle" className="hh-letter">{h.id}</text>
              <text x={28} y={-12} className="hh-name hh-full">{h.name}</text>
              <text x={28} y={-12} className="hh-name hh-short">{h.short}</text>
            </Scr>
            <Scr x={h.x + h.w} y={h.y} className="hh-r">
              <text x={0} y={-12} textAnchor="end">
                {note && <tspan className="hh-note">{note}</tspan>}
                <tspan dx={note ? 10 : 0} className="hh-qi">{(s.qi * 100).toFixed(1)}</tspan>
              </text>
            </Scr>
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Outside the fence: suppliers and customers
// ---------------------------------------------------------------------------

export function ExternalLayer() {
  const out = useOutStates();
  const support = useSim((s) => s.support);
  const sealOpen = useSim((s) => !!s.incidents.seal && s.incidents.seal.resolvedAt == null);
  return (
    <g>
      {EXTERNALS.map((e) => {
        const isCust = e.id === 'CUST';
        const hot = isCust && support > 6 && sealOpen;
        const state = hot ? 'alert' : isCust && (out.CUST === 'alert' || out.CUST === 'risk') ? 'risk' : 'ok';
        return (
          <g
            key={e.id}
            className={`ext st-${state}`}
            onClick={(ev) => {
              if (camera.wasDrag()) return;
              ev.stopPropagation();
              if (isCust) useUI.getState().setSupport(true);
            }}
          >
            <g transform={`translate(${e.x},${e.y})`}>
              <circle r={44} className="ext-body" />
              <g transform="scale(1.5)" className="ext-icon">
                {isCust ? (
                  <path d="M-6 -2a4 4 0 1 0 0.01 0zM-13 11c0-5 3-8 7-8s7 3 7 8M6 -4a3.4 3.4 0 1 0 0.01 0zM4 3.4c4 0 8 2.4 8 7.6" />
                ) : (
                  <path d="M-14 -6h16v14h-16zM2 -1h7l4 5v4h-11zM-9 11a2.4 2.4 0 1 0 0.01 0zM7 11a2.4 2.4 0 1 0 0.01 0z" />
                )}
              </g>
            </g>
            <Scr x={e.x} y={e.y + 44} className="ext-label">
              <text y={18} textAnchor="middle" className="n">{e.name}</text>
              <text y={32} textAnchor="middle" className="m">{isCust ? `${support} open support cases` : e.sub}</text>
            </Scr>
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Ripple: the route one flaw takes through the plant, marked on the drawing
// ---------------------------------------------------------------------------

export function RippleLayer({ part }: { part: 'marks' | 'pins' }) {
  const incidents = useSim((s) => s.incidents);
  const st = useSim((s) => s.st);
  const support = useSim((s) => s.support);
  const pins = useUI((s) => s.pins);
  const open = activeIncidents(incidents);
  if (!open.length) return null;
  return (
    <g className="ripple">
      {open.map(({ sc, inc }) => {
        const states = stepStates(sc, inc, st, support);
        return (
          <g key={sc.id}>
            {part === 'marks' && sc.steps.map((step, i) => {
              const from = stepFrom(sc, i);
              if (!from) return null;
              const s = states[i];
              if (s === 'pending' || s === 'cleared') return null;
              const d = roundedPath(pathBetween(from, step.node), 8);
              const hit = isHit(s);
              return (
                <g key={i} className={hit ? 'rp-hit' : 'rp-exp'}>
                  <path d={d} className="rp-mark" />
                  {hit && <path d={d} className="rp-run" />}
                </g>
              );
            })}
            {part === 'pins' && pins &&
              sc.steps.map((step, i) => {
                const s = states[i];
                if (s === 'pending' || s === 'cleared') return null;
                const p = worldPos(step.node);
                const w = step.pin.length * 5.9 + 16;
                // outside the fence the note sits clear of the node and its caption
                const ext = step.node === 'SUP' ? -1 : step.node === 'CUST' ? 1 : 0;
                const up = ext ? ext < 0 : i % 2 === 0;
                const by = ext ? (up ? -26 : 40) : up ? -40 : 22;
                return (
                  <Scr key={`pin${i}`} x={p.x} y={p.y + ext * 44} className={`pin ${isHit(s) ? 'hit' : 'exp'}`}>
                    {!ext && <path d={`M0 ${up ? -15 : 15}V${up ? -22 : 22}`} className="pin-stem" />}
                    <rect x={-w / 2 - 9} y={by} width={w + 18} height={18} className="pin-box" />
                    <rect x={-w / 2 - 9} y={by} width={18} height={18} className="pin-num-bg" />
                    <text x={-w / 2} y={by + 13} textAnchor="middle" className="pin-num">{i + 1}</text>
                    <text x={-w / 2 + 15} y={by + 13} className="pin-note">{step.pin}</text>
                  </Scr>
                );
              })}
          </g>
        );
      })}
    </g>
  );
}

export type { HallId };

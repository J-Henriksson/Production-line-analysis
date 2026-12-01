// Live drawing layers driven by the store.
//
// One drawing, four altitudes. What a mark means stays the same at every zoom:
// a square frame is a machine, the dot inside it is the product it makes.
import { memo, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  CELL, CHAIN, DOWNSTREAM, EXTERNALS, EXT_BY_ID, FLOWS, HALLS, HALL_BY_ID, LINKS, ORG, PORT_BY_ID, SERVICES, SITE_RECT, STATIONS, STATION_BY_ID,
  edgeValue, flowPoints, flowUph, linkPoints, linkUph, polyLength, roundedPath, serviceUsers, valueOfNode, weightOf, worldPos,
  type ChainNode, type HallId, type Pt, type StationDef,
} from '../data/plant';
import { FEEDS, feedUrl } from '../data/feeds';
import {
  activeIncidents, allHallSummaries, components, lostToday, nodeState, oee, plantOEE, topDefect, unitsPerSecond, useSim,
  type MachState, type NodeState, type StationRT,
} from '../sim/store';
import { atRisk, isHit, pathBetween, stepFrom, stepStates, type StepState } from '../sim/ripple';
import { sek } from '../sim/money';
import { isNarrow, useUI } from '../sim/ui';
import { camera } from './camera';
import { Scr, refs } from './place';
import { METHOD_BY_ID, isCamera, type Method } from '../data/policy';
import { MethodChart } from '../video/MethodViews';
import { usePolicy } from '../sim/policy';
import { PITCH } from '../sim/line';

export const DRAWER_W = 560;

/** Belts inside the halls: plant geometry that is gone at supply-chain level. */
const WORLD_IN_HALL = refs(camera.world, camera.fades.nochain);

type EdgeState = 'ok' | 'risk' | 'alert';
const RANK: Record<EdgeState, number> = { ok: 0, risk: 1, alert: 2 };

function outStates(st: Record<string, StationRT>) {
  const out: Record<string, EdgeState> = {};
  for (const s of STATIONS) {
    const r = st[s.id];
    out[s.id] = r.status === 'alert' ? 'alert' : r.risk ? 'risk' : 'ok';
  }
  const edges = [...FLOWS, ...LINKS];
  for (let pass = 0; pass < 6; pass++) {
    for (const e of edges) {
      if (e.rework || STATION_BY_ID[e.to]) continue;
      const a = out[e.from] ?? 'ok';
      const b = out[e.to] ?? 'ok';
      if (RANK[a] > RANK[b]) out[e.to] = a;
    }
  }
  return out;
}

/** The same object from one reading to the next for as long as no state in it has changed, so the belts are left alone. */
export function useOutStates() {
  return useSim(useShallow((s) => outStates(s.st)));
}

/** Everything a hovered station feeds, so its reach can be drawn on the plan. */
function useHoverReach() {
  const id = useUI((s) => s.hover?.id ?? null);
  return useMemo(() => (id && DOWNSTREAM[id] ? { id, set: DOWNSTREAM[id] } : null), [id]);
}

/** Go to one machine: zoom until it fills the view, and open its sheet. */
export function selectStation(id: string) {
  const ui = useUI.getState();
  if (ui.page !== 'plant') ui.setPage('plant');
  ui.setHover(null);
  if (isNarrow()) {
    // On a phone the sheet covers the map, so the first tap only travels to the machine.
    // A second tap on the machine you are already at opens its sheet.
    camera.setInset(0);
    if (ui.level === 'machine' && ui.focusStation === id) ui.select(id);
    else {
      ui.select(null);
      camera.fitStation(id);
    }
    return;
  }
  ui.select(id);
  camera.setInset(DRAWER_W);
  camera.fitStation(id);
}

const pct = (v: number) => (v * 100).toFixed(0);

// ---------------------------------------------------------------------------
// Beyond the fence: suppliers and customers (supply-chain altitude)
// ---------------------------------------------------------------------------

const GATE_X = -760;
export function chainPath(n: ChainNode): Pt[] {
  const g = EXT_BY_ID[n.side === 'in' ? 'SUP' : 'CUST'];
  const a = { x: n.x + 16, y: n.y };
  const b = { x: g.x - 44, y: g.y };
  const pts = [a, { x: GATE_X, y: n.y }, { x: GATE_X, y: g.y }, b];
  return n.side === 'in' ? pts : pts.reverse();
}

export function ChainLayer() {
  const incidents = useSim((s) => s.incidents);
  const st = useSim((s) => s.st);
  const support = useSim((s) => s.support);
  const { m: marks, money, risk } = useMemo(() => {
    let risk = 0;
    const money: Record<string, number> = {};
    const m: Record<string, StepState> = {};
    for (const { sc, inc } of activeIncidents(incidents)) {
      const states = stepStates(sc, inc, st, support);
      risk += atRisk(sc, states);
      sc.steps.forEach((step, i) => {
        if (step.chain) {
          m[step.chain] = states[i];
          money[step.chain] = atRisk(sc, states);
        }
        if (step.node === 'CUST' && (states[i] === 'breach' || states[i] === 'exposed')) for (const n of CHAIN) if (n.side === 'out') m[n.id] = m[n.id] === 'breach' ? 'breach' : states[i];
      });
    }
    return { m, money, risk };
  }, [incidents, st, support]);
  const { oee: o } = plantOEE(st);
  const lost = lostToday(st);
  const qi = useSim((s) => s.plantHist[s.plantHist.length - 1]);
  return (
    <g ref={camera.fades.chain} className="chain-layer">
      {CHAIN.map((n) => {
        const s = marks[n.id];
        const tone = s === 'cause' || s === 'breach' ? 'hit' : s === 'exposed' ? 'exp' : 'ok';
        return (
          <g key={n.id} className={`cn t-${tone}`}>
            <g ref={camera.world}>
              <path d={roundedPath(chainPath(n), 26)} className="cn-link" />
            </g>
            <Scr x={n.x} y={n.y}>
              <rect x={-9} y={-9} width={18} height={18} className="cn-box" />
              <text x={17} y={-9} className="cn-name">{n.name}</text>
              <text x={17} y={17} className="cn-sub">{n.sub}</text>
              {s && <text x={17} y={31} className="cn-state">{s === 'cause' ? `cause of an open flaw · SEK ${sek(money[n.id] ?? 0)} at risk` : s === 'breach' ? 'complaints tied to an open flaw' : 'suspect pumps on the way'}</text>}
            </Scr>
          </g>
        );
      })}
      <Scr x={GATE_X} y={EXT_BY_ID.SUP.y} className="cn-cap"><text x={10} y={-10}>inbound</text></Scr>
      <Scr x={GATE_X} y={EXT_BY_ID.CUST.y} className="cn-cap"><text x={10} y={-10}>outbound</text></Scr>
      <Scr x={SITE_RECT.x} y={SITE_RECT.y} className="plant-cap">
        <text y={-34} className="pc-name">{ORG.site}</text>
        <text y={-14} className="pc-sub">quality {(qi * 100).toFixed(1)} · OEE {pct(o)} % · lost today SEK {sek(lost)}<tspan className={risk ? 'pc-risk' : ''}> · at risk SEK {sek(risk)}</tspan></text>
      </Scr>
    </g>
  );
}

// ---------------------------------------------------------------------------
// Conveyors, inter-hall links and utility lines
// ---------------------------------------------------------------------------

interface EdgeProps {
  id: string;
  pts: Pt[];
  state: EdgeState;
  big?: boolean;
  rework?: boolean;
  reach?: boolean;
  w: number; // line weight in pixels: what a part is worth on this stretch
  uph: number; // parts per hour this belt carries
}

/** Pixels a part between halls stands proud of its line, however far out the drawing is zoomed. */
const PART_MARGIN = 3.5;

const Edge = memo(function Edge({ id, pts, state, big, rework, reach, w, uph }: EdgeProps) {
  const d = roundedPath(pts, big ? 14 : 8);
  const len = polyLength(pts);
  const rate = unitsPerSecond(uph); // parts per second onto this belt, the same pace the counters run at
  // One part is released every 1/rate seconds and rides the belt at PITCH * rate. Each drawn part
  // loops through `n` release slots: it travels for `ride` of that loop and waits out of sight for the rest.
  const n = Math.max(1, Math.ceil(len / PITCH - 1e-6));
  const loop = rate > 0 ? n / rate : 0;
  const ride = Math.min(1, len / PITCH / n);
  const whole = ride > 0.999;
  const dur = `${loop.toFixed(3)}s`;
  const pid = `p-${id}`;
  const pw = big ? 8 : 5.5;
  const ph = big ? 5 : 3.6;
  // Between halls a part never shrinks below the line it rides: --pm is the on-screen height it
  // keeps (the line's weight plus a margin) over its drawn height. The stylesheet turns it into a scale.
  const style = big ? ({ '--pm': ((w + PART_MARGIN) / ph).toFixed(3) } as CSSProperties) : undefined;
  return (
    <g className={`edge e-${state} ${big ? 'big' : ''} ${rework ? 'rework' : ''} ${reach ? 'rc' : ''}`} style={style}>
      <path d={d} className="belt" />
      <path d={d} id={pid} className="line" style={{ strokeWidth: w }} />
      {rate > 0 && (!rework || state !== 'ok')
        ? Array.from({ length: n }, (_, i) => {
            // releases are timed from the drawing's own clock, so every belt on a line steps together
            const begin = `${(-i / rate).toFixed(3)}s`;
            // the group rides the belt; the rect inside it is free to be scaled by the stylesheet
            return (
              <g key={`${state}-${i}`} className={`part ${state !== 'ok' && i % 2 === 0 ? 'bad' : ''}`}>
                {whole ? (
                  <animateMotion dur={dur} begin={begin} repeatCount="indefinite" rotate="auto">
                    <mpath href={`#${pid}`} />
                  </animateMotion>
                ) : (
                  <>
                    <animateMotion dur={dur} begin={begin} repeatCount="indefinite" rotate="auto" calcMode="linear" keyPoints="0;1;1" keyTimes={`0;${ride.toFixed(4)};1`}>
                      <mpath href={`#${pid}`} />
                    </animateMotion>
                    <animate attributeName="visibility" calcMode="discrete" values="visible;hidden" keyTimes={`0;${ride.toFixed(4)}`} dur={dur} begin={begin} repeatCount="indefinite" />
                  </>
                )}
                <rect x={-pw / 2} y={-ph / 2} width={pw} height={ph} />
              </g>
            );
          })
        : null}
    </g>
  );
});

// A belt's course, weight and pace never change, so they are worked out once. Handed the same
// course each time, a belt (and every part riding it) is only redrawn when its state changes.
const HALL_FLOWS = HALLS.map((h) => ({
  hall: h.id,
  flows: FLOWS.filter((f) => (STATION_BY_ID[f.from]?.hall ?? PORT_BY_ID[f.from]?.hall) === h.id).map((f, i) => ({
    f,
    key: `${f.from}-${f.to}-${i}`,
    id: `${f.from}-${f.to}`.replace(/\./g, '_'),
    pts: flowPoints(f),
    w: f.rework ? 1.25 : weightOf(edgeValue(f.from, f.to)),
    uph: flowUph(f.from, f.to, f.rework),
  })),
}));
const LINK_EDGES = LINKS.map((l) => ({ l, pts: linkPoints(l), w: l.rework ? 1.25 : weightOf(valueOfNode(l.from)), uph: linkUph(l) }));

export function FlowsLayer() {
  const out = useOutStates();
  const hv = useHoverReach();
  return (
    <g ref={WORLD_IN_HALL} className="in-hall">
      {HALL_FLOWS.map((h) => (
        <g key={h.hall} className="hall-group" data-hall={h.hall}>
          {h.flows.map(({ f, key, id, pts, w, uph }) => (
            <Edge key={key} id={id} pts={pts} state={out[f.from] ?? 'ok'} rework={f.rework} reach={!!hv && !f.rework && (f.from === hv.id || hv.set.has(f.from))} w={w} uph={uph} />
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
    <g ref={camera.ikScope}>
      {LINK_EDGES.map(({ l, pts, w, uph }) => {
        const state = out[l.from] ?? 'ok';
        return (
          <g key={l.id}>
            <g ref={camera.world}>
              <Edge id={`L-${l.id}`} pts={pts} state={state} big rework={l.rework} reach={!!hv && !l.rework && hv.set.has(l.from)} w={w} uph={uph} />
            </g>
            {l.labelAt && (
              <Scr x={l.labelAt[0]} y={l.labelAt[1]} fade="plant" className={`link-label lv-plant e-${state}`}>
                <text textAnchor="middle" y={3}>{l.label}{!l.rework && <tspan className="ll-v" dx={7}>SEK {sek(valueOfNode(l.from))} each</tspan>}</text>
              </Scr>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Utility lines. Drawn dotted: they carry air and coolant, not parts. */
export function ServiceLayer() {
  const st = useSim((s) => s.st);
  const hover = useUI((s) => s.hover?.id ?? null);
  return (
    <g ref={camera.fades.nochain} className="services in-hall">
      {SERVICES.map((sv) => {
        const m = st[sv.from].mstatus;
        return (
          <g key={sv.id} className={`svc m-${m} ${hover === sv.from ? 'rc' : ''}`}>
            <g ref={camera.world}>
              <path d={roundedPath(sv.pts.map(([x, y]) => ({ x, y })), 8)} />
            </g>
            <Scr x={sv.labelAt[0]} y={sv.labelAt[1]} fade="plant" className="lv-plant">
              <text textAnchor="middle" y={3}>{sv.label}</text>
            </Scr>
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Stations: machine frame, product dot
// ---------------------------------------------------------------------------

const R = 13;

interface NodeProps {
  def: StationDef;
  conf: number;
  health: number;
  state: NodeState;
  mach: MachState;
  forecast: number | null;
  selected: boolean;
  reach: boolean;
  method: Method;
}

const StationNode = memo(function StationNode({ def, conf, health, state, mach, forecast, selected, reach, method }: NodeProps) {
  const unmon = !def.machineOnly && method === 'none';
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
  // a process step is a square; an inspection gate is a diamond, as on a flowchart
  const F = def.gate ? R * 0.84 : R;
  const mark = useCallback((el: SVGGElement | null) => (el ? camera.place(el, x, y, 'marker') : undefined), [x, y]);
  return (
    <g
      className={`stn st-${state} m-${mach} ${def.gate ? 'gate' : ''} ${selected ? 'selected' : ''} ${reach ? 'rc' : ''} ${unmon ? 'unmon' : ''}`}
      data-id={def.id}
      onClick={(e) => {
        if (camera.wasDrag()) return;
        e.stopPropagation();
        selectStation(def.id);
      }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && useUI.getState().setHover({ id: def.id, x: e.clientX, y: e.clientY })}
      onPointerLeave={() => useUI.getState().setHover(null)}
    >
      <g className="mk" ref={mark}>
        <circle r={R + 12} className="hit" />
        {(state === 'alert' || mach === 'fault') && <rect x={-F} y={-F} width={F * 2} height={F * 2} className="ping" transform={def.gate ? 'rotate(45)' : undefined} />}
        <rect x={-F} y={-F} width={F * 2} height={F * 2} className="mach" transform={def.gate ? 'rotate(45)' : undefined} />
        {def.machineOnly ? (
          <path d="M-6 -3.5H6M-6 3.5H6" className="util-mark" />
        ) : unmon ? (
          <circle r={4.6} className="prod" />
        ) : state === 'alert' ? (
          <>
            <circle r={8.6} className="prod" />
            <path d="M-3.4 -3.4L3.4 3.4M3.4 -3.4L-3.4 3.4" className="cross" />
          </>
        ) : (
          <circle r={state === 'ok' ? 4 : 5.6} className="prod" />
        )}
        {selected && <path d={`M${-R - 9} ${-R - 2}v-7h7M${R + 9} ${-R - 2}v-7h-7M${-R - 9} ${R + 2}v7h7M${R + 9} ${R + 2}v7h-7`} className="sel" />}
      </g>
      {forecast != null && (
        <Scr x={x} y={y} className="fc-chip">
          <rect x={13} y={10} width={46} height={16} />
          <text x={36} y={21.5} textAnchor="middle">{forecast} min</text>
        </Scr>
      )}
      <Scr x={x + lx} y={y + ly} fade="label" className="stn-label lv-label">
        <text y={dy} textAnchor={anchor} className="n">{def.name}</text>
        <text y={dy + 13} textAnchor={anchor} className="m">
          {!def.machineOnly && <tspan className="k">{METHOD_BY_ID[method].short}</tspan>}
          {!def.machineOnly && !unmon && <tspan dx={5} className="c">{conf.toFixed(3)}</tspan>}
          <tspan dx={def.machineOnly ? 0 : 7} className="h">{pct(health)} %</tspan>
          {!def.machineOnly && <tspan dx={7} className="v">SEK {sek(def.value)}</tspan>}
        </text>
      </Scr>
    </g>
  );
});

export function StationsLayer() {
  const st = useSim((s) => s.st);
  const plan = usePolicy((s) => s.plan);
  const selected = useUI((s) => s.selected);
  // a station's readings change twice a second; they are only handed down while they are lettered,
  // so at every other zoom a mark is redrawn when its state changes and not before
  const labels = useUI((s) => s.labels);
  const hv = useHoverReach();
  return (
    <g ref={camera.fades.nochain} className="in-hall">
      {HALLS.map((h) => (
        <g key={h.id} className="hall-group" data-hall={h.id}>
          {STATIONS.filter((s) => s.hall === h.id).map((def) => {
            const r = st[def.id];
            return (
              <StationNode
                key={def.id} def={def} conf={labels ? r.conf : 0} health={labels ? r.health : 0} state={nodeState(r)} mach={r.mstatus} forecast={r.forecast}
                selected={selected === def.id} reach={!!hv && (hv.id === def.id || hv.set.has(def.id))} method={plan[def.id]?.method ?? 'video'}
              />
            );
          })}
        </g>
      ))}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Each machine's card. Above the line, what watches the product and what it says;
// below the line, how the machine itself is running. Zoomed into a hall every
// machine carries one, with the headline figures; closer in it is the full sheet.
// ---------------------------------------------------------------------------

export const camRect = (x: number, y: number) => ({ x: x - CELL.w / 2 + 4, y: y - CELL.h / 2 + 4, w: 85.33, h: 48 });

const STATE_WORD: Record<NodeState, string> = { ok: 'ok', warn: 'degrading', alert: 'flaw', risk: 'suspect' };

const MachineCell = memo(function MachineCell({ def, r, defect, method, full }: { def: StationDef; r: StationRT; defect: string; method: Method; full: boolean }) {
  const p = worldPos(def.id);
  const x0 = p.x - CELL.w / 2 + 2;
  const top = p.y - CELL.h / 2 + 2;
  const bot = p.y + 16;
  const cr = camRect(p.x, p.y);
  const comps = components(def, r);
  const o = oee(def, r);
  const state = nodeState(r);
  const feed = FEEDS[def.id];
  const rate = (r.defects / Math.max(1, r.inspected)) * 100;
  const svc = SERVICES.find((s) => s.from === def.id);
  const blind = !def.machineOnly && method === 'none';
  const worst = comps.reduce((a, c) => (c.sev > a.sev ? c : a), comps[0]);
  const open = (e: React.MouseEvent) => {
    if (camera.wasDrag()) return;
    e.stopPropagation();
    selectStation(def.id);
  };
  return (
    <g className={`mcell st-${state} m-${r.mstatus} ${full ? 'full' : 'mini'} ${blind ? 'blind' : ''}`} onClick={open}>
      <Scr sheet={full} card={!full} x={x0} y={top} className="mc-title">
        <text y={full ? -6 : -4}>{def.name}{full && <tspan dx={8} className="mc-code">{def.code}</tspan>}</text>
      </Scr>
      <g ref={camera.world}>
        <rect x={x0} y={top} width={CELL.w - 4} height={52} className="mc-panel" />
        <rect x={x0} y={bot} width={CELL.w - 4} height={52} className="mc-panel" />
        {!def.machineOnly && (
          <>
            {/* what watches the product: the camera's picture, or the instrument of its method */}
            {isCamera(method) ? (
              feed && (
                <image
                  href={feedUrl(feed.key, 'jpg')} x={feed.flip ? -cr.x - cr.w : cr.x} y={cr.y} width={cr.w} height={cr.h}
                  preserveAspectRatio="xMidYMid slice" transform={feed.flip ? 'scale(-1,1)' : undefined} className="mc-still"
                />
              )
            ) : (
              <MethodChart id={def.id} method={method} frame={cr} />
            )}
            <rect x={cr.x} y={cr.y} width={cr.w} height={cr.h} className="mc-cam" />
          </>
        )}
      </g>
      {def.machineOnly ? (
        full ? (
          <Scr sheet x={x0 + 4} y={top + 2} className="mc-prod">
            <text y={12} className="mc-l">Utility</text>
            <text y={36} className="mc-big">{def.supplies}</text>
            <text y={51} className="mc-cap">no product of its own</text>
            {svc && <text y={70} className="mc-cap">{serviceUsers(svc).length} machines in Hall {svc.hall} draw on it</text>}
          </Scr>
        ) : (
          <Scr card x={x0 + 4} y={top + 2} className="mc-prod">
            <text y={19} className="mc-big">{def.supplies}</text>
            <text y={33} className="mc-cap">utility, no product of its own</text>
            {svc && <text y={46} className="mc-cap">{serviceUsers(svc).length} machines in Hall {svc.hall} draw on it</text>}
          </Scr>
        )
      ) : (
        <>
          {full ? (
            <Scr sheet x={cr.x + cr.w + 4} y={top + 2} className="mc-prod">
              <text y={12} className="mc-l">Product<tspan dx={8} className="mc-worth">SEK {sek(def.value)} each</tspan></text>
              <text y={36} className="mc-big">{blind ? '—' : r.conf.toFixed(3)}</text>
              <text y={51} className="mc-cap">{blind ? 'not inspected here' : METHOD_BY_ID[method].signal}</text>
              {!blind && <text y={70} className="mc-cls">{state === 'alert' || state === 'warn' ? defect : def.classes[0]}</text>}
              {!blind && <text y={85} className="mc-cap">{rate.toFixed(1)} % defects today</text>}
              <text y={101} className="mc-money">SEK {sek(r.lost)} lost here today</text>
            </Scr>
          ) : (
            <Scr card x={cr.x + cr.w + 5} y={top + 2} className="mc-prod">
              <text y={19} className="mc-big">{blind ? '—' : r.conf.toFixed(3)}</text>
              <text y={33} className="mc-cls">{blind ? 'unchecked' : STATE_WORD[state]}</text>
              <text y={46} className="mc-cap">{METHOD_BY_ID[method].tab.toLowerCase()}{blind ? '' : ` · ${rate.toFixed(1)} %`}</text>
            </Scr>
          )}
        </>
      )}
      {full ? (
        <>
          <Scr sheet x={x0 + 4} y={bot + 2} className="mc-mach">
            <text y={12} className="mc-l">Machine</text>
            <text x={64} y={12} className="mc-h">health {pct(r.health)} %<tspan dx={10} className="mc-o">OEE {pct(o.oee)} %</tspan></text>
          </Scr>
          {comps.map((c, i) => (
            <Scr sheet key={c.key} x={x0 + 4 + (i % 2) * 78} y={bot + 14 + Math.floor(i / 2) * 18} className={`mc-comp ${c.sev > 0.55 ? 'bad' : c.sev > 0.28 ? 'watch' : ''}`}>
              <text y={9} className="cn">{c.name}</text>
              <text y={23} className="cv">{c.value.toFixed(c.dp)} <tspan className="cu">{c.unit}</tspan></text>
            </Scr>
          ))}
        </>
      ) : (
        <Scr card x={x0 + 4} y={bot + 2} className={`mc-mach mc-comp ${worst.sev > 0.55 ? 'bad' : worst.sev > 0.28 ? 'watch' : ''}`}>
          <text y={13} className="mc-h">health {pct(r.health)} %<tspan dx={9} className="mc-o">OEE {pct(o.oee)} %</tspan></text>
          <text y={28} className="cn">{worst.name}</text>
          <text x={148} y={28} textAnchor="end" className="cv">{worst.value.toFixed(worst.dp)} <tspan className="cu">{worst.unit}</tspan></text>
          <text y={43} className="mc-money">SEK {sek(r.lost)} lost today</text>
        </Scr>
      )}
    </g>
  );
});

/**
 * The machines in or near the view. Only they get a card: a card is twenty lines of lettering, and
 * forty of them re-set on every reading is what made the drawing stall once it was zoomed in.
 */
function useInView(on: boolean) {
  const [ids, setIds] = useState('');
  useEffect(() => {
    if (!on) return;
    return camera.subscribe(() => {
      const vb = camera.viewBox();
      const mx = CELL.w * 0.75;
      const my = CELL.h * 0.75;
      let seen = '';
      for (const s of STATIONS) {
        const p = worldPos(s.id);
        if (p.x > vb.x - mx && p.x < vb.x + vb.w + mx && p.y > vb.y - my && p.y < vb.y + vb.h + my) seen += `${s.id} `;
      }
      setIds(seen);
    });
  }, [on]);
  return useMemo(() => new Set(ids.split(' ')), [ids]);
}

export function MachineLayer() {
  const cards = useUI((s) => s.cards);
  const full = useUI((s) => s.fullCards);
  const st = useSim((s) => s.st);
  const incidents = useSim((s) => s.incidents);
  const plan = usePolicy((s) => s.plan);
  const inView = useInView(cards);
  if (!cards) return null;
  return (
    <g ref={camera.fades.cards} className="machine-layer">
      {HALLS.map((h) => (
        <g key={h.id} className="hall-group" data-hall={h.id}>
          {STATIONS.filter((s) => s.hall === h.id && inView.has(s.id)).map((def) => (
            <MachineCell key={def.id} def={def} r={st[def.id]} defect={topDefect(def.id, incidents)} method={plan[def.id]?.method ?? 'video'} full={full} />
          ))}
        </g>
      ))}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Ports: where a hall hands over to the next one (line altitude only)
// ---------------------------------------------------------------------------

export function PortsLayer() {
  return (
    <g ref={camera.fades.line} className="lv-line">
      {HALLS.map((h) => (
        <g key={h.id} className="hall-group ports" data-hall={h.id}>
          {h.ports.map((p) => {
            const x = h.x + p.x;
            const y = h.y + p.y;
            const peer = p.peer === 'SUP' ? 'suppliers' : p.peer === 'CUST' ? 'customers' : `Hall ${p.peer} · ${HALL_BY_ID[p.peer].short}`;
            const text = p.dir === 'in' ? `from ${peer}` : `to ${peer}`;
            const side = p.side;
            const tx = side === 'l' ? -10 : side === 'r' ? 10 : 9;
            const ty = side === 'b' ? 17 : -9;
            const anchor = side === 'l' ? 'end' : 'start';
            const onClick = (e: React.MouseEvent) => {
              e.stopPropagation();
              if (camera.wasDrag()) return;
              if (p.peer === 'CUST') useUI.getState().setSupport(true);
              else if (p.peer === 'SUP') camera.fitChain();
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

/** One hall's outline and header. It is handed what it letters, so it is redrawn when that changes and not on every reading. */
const HallHead = memo(function HallHead({ id, state, tone, note, lost, qi, last, focus }: { id: HallId; state: string; tone: string; note: string; lost: string; qi: string; last: string; focus: boolean }) {
  const h = HALL_BY_ID[id];
  const go = (e: React.MouseEvent) => {
    if (camera.wasDrag()) return;
    e.stopPropagation();
    camera.fitHall(h.id);
  };
  return (
    <g className={`hall-head st-${state} t-${tone} ${focus ? 'focus' : ''}`}>
      <g ref={camera.world}>
        {state === 'risk' && <rect x={h.x} y={h.y} width={h.w} height={h.h} className="hall-expo" />}
        <rect x={h.x} y={h.y} width={h.w} height={h.h} className="hall-outline" />
      </g>
      <Scr x={h.x} y={h.y} fade="nochain" className="hh-l lv-nochain" onClick={go}>
        <rect x={7} y={7} width={20} height={20} className="hh-box" />
        <text x={17} y={22} textAnchor="middle" className="hh-letter">{h.id}</text>
        <text x={35} y={22} className="hh-name hh-full">{h.name}</text>
        <text x={35} y={22} className="hh-name hh-short">{h.short}</text>
      </Scr>
      <Scr x={h.x + h.w} y={h.y} fade="nochain" className="hh-r lv-nochain">
        <text x={-9} y={22} textAnchor="end">
          {note && <tspan className="hh-note">{note}</tspan>}
          {lost && <tspan dx={note ? 10 : 0} className="hh-lost">−{lost}</tspan>}
          {qi && <tspan dx={8} className="hh-qi">Q {qi}</tspan>}
          <tspan dx={8} className={`hh-oee ${note ? 'has-note' : ''}`}>{last}</tspan>
        </text>
      </Scr>
      <Scr x={h.x + h.w / 2} y={h.y + h.h / 2} fade="chain" className="hh-chain">
        <text textAnchor="middle" y={5}>{h.short}</text>
      </Scr>
      <Scr x={h.x + h.w / 2} y={h.y + h.h / 2} className="hh-mark">
        <text textAnchor="middle" y={11}>{h.id}</text>
      </Scr>
    </g>
  );
});

export function HallLayer() {
  const st = useSim((s) => s.st);
  const sums = useMemo(() => allHallSummaries(st), [st]);
  const focus = useUI((s) => s.focusHall);
  return (
    <g>
      {HALLS.map((h) => {
        const s = sums[h.id];
        const note = s.alerts > 0 ? `${s.alerts} in breach` : s.faults > 0 ? `${s.faults} machine ${s.faults === 1 ? 'fault' : 'faults'}` : s.warns > 0 ? `${s.warns} degrading` : s.risks > 0 ? `${s.risks} with suspect pumps` : s.forecasts > 0 ? 'breach predicted' : '';
        const tone = s.alerts || s.faults || s.warns ? 'alert' : s.risks ? 'risk' : s.forecasts ? 'fc' : 'ok';
        return (
          <HallHead
            key={h.id} id={h.id} state={s.state} tone={tone} note={note} focus={focus === h.id}
            lost={s.lost >= 1 ? sek(s.lost) : ''} qi={h.id !== 'U' ? (s.qi * 100).toFixed(1) : ''}
            last={h.id === 'U' ? `health ${pct(s.health)}` : `OEE ${pct(s.oee)}`}
          />
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// The gates in the fence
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
              else camera.fitChain();
            }}
          >
            <g ref={camera.world}>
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
            </g>
            <Scr x={e.x} y={e.y + 44} fade="nochain" className="ext-label lv-nochain">
              <text y={18} textAnchor="middle" className="n">{isCust ? 'Customers & field' : 'Suppliers'}</text>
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
    <g ref={part === 'marks' ? camera.world : undefined} className="ripple">
      {open.map(({ sc, inc }) => {
        const states = stepStates(sc, inc, st, support);
        return (
          <g key={sc.id}>
            {part === 'marks' && sc.steps.map((step, i) => {
              const s = states[i];
              if (s === 'pending' || s === 'cleared') return null;
              const hit = isHit(s);
              const from = stepFrom(sc, i);
              const paths: string[] = [];
              if (from) paths.push(roundedPath(pathBetween(from, step.node), 8));
              // carry the mark out through the gate to whoever is on the other side
              if (step.chain) paths.push(roundedPath(chainPath(CHAIN.find((n) => n.id === step.chain)!), 26));
              if (step.node === 'CUST' && hit) for (const n of CHAIN) if (n.side === 'out') paths.push(roundedPath(chainPath(n), 26));
              return (
                <g key={i} className={hit ? 'rp-hit' : 'rp-exp'}>
                  {paths.map((d, j) => (
                    <g key={j}>
                      <path d={d} className="rp-mark" />
                      {hit && <path d={d} className="rp-run" />}
                    </g>
                  ))}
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
                const by = ext ? (up ? -26 : 40) : up ? -42 : 24;
                return (
                  <Scr key={`pin${i}`} x={p.x} y={p.y + ext * 44} className={`pin ${isHit(s) ? 'hit' : 'exp'}`}>
                    {!ext && <path d={`M0 ${up ? -17 : 17}V${up ? -24 : 24}`} className="pin-stem" />}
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

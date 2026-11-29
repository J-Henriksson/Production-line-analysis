import { DOWNSTREAM, HALLS, HALL_BY_ID, ORG, STATIONS, STATION_BY_ID, type HallId } from '../data/plant';
import { SCENARIO_BY_ID } from '../data/scenarios';
import { allHallSummaries, camId, nodeState, oee, useSim } from '../sim/store';
import { LEVELS, useUI, type Level } from '../sim/ui';
import { sek } from '../sim/money';
import { Icon } from '../components/Icon';
import { Sparkline } from '../components/Sparkline';
import { METHOD_BY_ID, TIER_BY_ID } from '../data/policy';
import { methodOf, thrOf, usePolicy } from '../sim/policy';
import { camera } from './camera';

export const STATE_LABEL = { ok: 'Nominal', warn: 'Degrading', alert: 'Below threshold', risk: 'Suspect pumps passing through' } as const;
export const MACH_LABEL = { ok: 'Running normally', warn: 'Degrading', fault: 'Fault' } as const;

export function MapUI() {
  const selected = useUI((s) => s.selected);
  const supportOpen = useUI((s) => s.supportOpen);
  return (
    <div className={`map-ui-layer ${selected || supportOpen ? 'has-drawer' : ''}`}>
      <Crumbs />
      <Ladder />
      <Controls />
      <OpenSheet />
      <Tooltip />
    </div>
  );
}

const release = () => {
  useUI.getState().select(null);
  camera.setInset(0);
};

/** The worst hall, then the worst machine in it: where "take me down a level" should land. */
function worst() {
  const st = useSim.getState().st;
  const sums = allHallSummaries(st);
  const rank = { alert: 0, warn: 1, risk: 2, ok: 3 };
  const hall = HALLS.slice().sort((a, b) => rank[sums[a.id].state] - rank[sums[b.id].state] || sums[a.id].qi - sums[b.id].qi)[0].id;
  const score = (id: string) => Math.min(st[id].conf, st[id].health);
  const station = (h: HallId) => STATIONS.filter((s) => s.hall === h).sort((a, b) => score(a.id) - score(b.id))[0].id;
  return { hall, station };
}

function goTo(level: Level) {
  const ui = useUI.getState();
  const sel = ui.selected ? STATION_BY_ID[ui.selected] : null;
  if (level === 'chain') {
    release();
    camera.fitChain();
  } else if (level === 'plant') {
    release();
    camera.fitPlant();
  } else if (level === 'floor') {
    const hall = sel?.hall ?? ui.focusHall ?? worst().hall;
    release();
    camera.fitHall(hall);
  } else {
    // the machine you were looking at, else the one in the worst shape nearby
    const st = useSim.getState().st;
    const score = (id: string) => Math.min(st[id].conf, st[id].health);
    const pool = ui.focusHall ? STATIONS.filter((s) => s.hall === ui.focusHall) : STATIONS.filter((s) => s.hall === worst().hall);
    camera.fitStation(sel?.id ?? ui.focusStation ?? pool.sort((a, b) => score(a.id) - score(b.id))[0].id);
  }
}

/** Phones: tapping a machine travels to it; this opens its full sheet. */
function OpenSheet() {
  const level = useUI((s) => s.level);
  const id = useUI((s) => s.focusStation);
  const selected = useUI((s) => s.selected);
  if (level !== 'machine' || !id || selected) return null;
  return (
    <button className="map-ui open-sheet btn solid" onClick={() => useUI.getState().select(id)}>
      {STATION_BY_ID[id].name}: open sheet
    </button>
  );
}

/** The four altitudes. Scrolling moves between them; this says where you are and jumps. */
function Ladder() {
  const level = useUI((s) => s.level);
  return (
    <div className="map-ui ladder">
      {LEVELS.map((l) => (
        <button key={l.id} className={level === l.id ? 'on' : ''} onClick={() => goTo(l.id)} title={l.hint}>
          <i />
          <span>{l.label}</span>
        </button>
      ))}
    </div>
  );
}

function Crumbs() {
  const level = useUI((s) => s.level);
  const focus = useUI((s) => s.focusHall);
  const focusStation = useUI((s) => s.focusStation);
  const selected = useUI((s) => s.selected);
  const sel = selected ? STATION_BY_ID[selected] : level === 'machine' && focusStation ? STATION_BY_ID[focusStation] : null;
  const hall = sel ? HALL_BY_ID[sel.hall] : (level === 'floor' || level === 'machine') && focus ? HALL_BY_ID[focus] : null;
  return (
    <nav className="map-ui crumbs">
      <button className={level === 'chain' ? 'cur' : ''} onClick={() => goTo('chain')}>Supply chain</button>
      {level !== 'chain' && (
        <>
          <span className="sep">/</span>
          <button className={!hall ? 'cur' : ''} onClick={() => goTo('plant')}>{ORG.site}</button>
        </>
      )}
      {hall && level !== 'chain' && (
        <>
          <span className="sep">/</span>
          <button className={!sel ? 'cur' : ''} onClick={() => { release(); camera.fitHall(hall.id); }}>Hall {hall.id} · {hall.name}</button>
        </>
      )}
      {sel && level !== 'chain' && (
        <>
          <span className="sep">/</span>
          <button className="cur">{sel.name}</button>
        </>
      )}
    </nav>
  );
}

function Controls() {
  const pins = useUI((s) => s.pins);
  const hasIncident = useSim((s) => Object.values(s.incidents).some((i) => i.resolvedAt == null));
  return (
    <div className="map-ui controls">
      <div className="zoom">
        <button onClick={() => camera.zoomBy(1.6)} title="Zoom in"><Icon name="plus" /></button>
        <button onClick={() => camera.zoomBy(1 / 1.6)} title="Zoom out"><Icon name="minus" /></button>
        <button onClick={() => goTo('plant')} title="Whole plant (F)"><Icon name="fit" /></button>
      </div>
      <div className="legend">
        <span><i className="lg lg-glyph" />machine, dot = product</span>
        <span><i className="lg lg-gate" />inspection gate</span>
        <span><i className="lg lg-weight" />thicker = worth more</span>
        <span><i className="lg lg-alert" />product flaw</span>
        <span><i className="lg lg-fault" />machine fault</span>
        <span><i className="lg lg-risk" />suspect pumps</span>
        <span><i className="lg lg-fc" />predicted</span>
        <span><i className="lg lg-route" />route</span>
        {hasIncident && (
          <button className={`lg-toggle ${pins ? 'on' : ''}`} onClick={() => useUI.getState().setPins(!pins)}>
            <Icon name="pin" size={12} /> {pins ? 'Hide notes' : 'Show notes'}
          </button>
        )}
      </div>
    </div>
  );
}

function Tooltip() {
  const hover = useUI((s) => s.hover);
  const level = useUI((s) => s.level);
  const st = useSim((s) => s.st);
  const plan = usePolicy();
  const incidents = useSim((s) => s.incidents);
  if (!hover || level === 'machine') return null;
  const def = STATION_BY_ID[hover.id];
  if (!def) return null;
  const r = st[def.id];
  const state = nodeState(r);
  const o = oee(def, r);
  const thr = thrOf(def.id, plan);
  const method = METHOD_BY_ID[methodOf(def.id, plan)];
  const watched = !def.machineOnly && method.id !== 'none';
  const inc = Object.values(incidents).find((i) => i.resolvedAt == null && SCENARIO_BY_ID[i.id].steps.some((x) => x.node === def.id));
  const feeds = [...DOWNSTREAM[def.id]].filter((n) => STATION_BY_ID[n]).length;
  const toField = DOWNSTREAM[def.id].has('CUST');
  const flipX = hover.x > window.innerWidth - 300;
  return (
    <div className={`map-ui tip st-${state} m-${r.mstatus}`} style={{ left: flipX ? hover.x - 276 : hover.x + 16, top: hover.y + 14 }}>
      <div className="tip-h">
        <span className="tip-name">{def.name}</span>
        <span className="mono dim">{def.machineOnly ? def.code : camId(def)}</span>
      </div>
      <div className="tip-two">
        {watched && (
          <div className="tip-p">
            <div className="tip-l">Product</div>
            <div className="tip-v mono">{r.conf.toFixed(3)}</div>
            <Sparkline data={r.hist.slice(-80)} threshold={thr} width={112} height={26} state={state} />
          </div>
        )}
        {!def.machineOnly && !watched && (
          <div className="tip-p">
            <div className="tip-l">Product</div>
            <div className="tip-v mono dim">not inspected</div>
          </div>
        )}
        <div className="tip-m">
          <div className="tip-l">Machine</div>
          <div className="tip-v mono">{(r.health * 100).toFixed(0)}<small> %</small></div>
          <Sparkline data={r.hHist.slice(-80)} width={112} height={26} state={r.mstatus === 'ok' ? 'ok' : 'alert'} min={0.55} max={1} />
        </div>
      </div>
      {!def.machineOnly && (
        <div className="tip-reach">
          <b>{method.label}</b>{watched && <> · alert below <b className="mono">{thr.toFixed(2)}</b></>} · {TIER_BY_ID[plan.plan[def.id].tier].label.toLowerCase()} station
        </div>
      )}
      {!def.machineOnly && (
        <div className="tip-reach">
          {def.gate ? 'Inspection gate. ' : ''}A part is worth <b>SEK {sek(def.value)}</b> here · <b>SEK {sek(r.lost)}</b> lost today
        </div>
      )}
      <div className="tip-reach">
        OEE <b>{(o.oee * 100).toFixed(0)} %</b> · feeds <b>{feeds}</b> {feeds === 1 ? 'machine' : 'machines'} downstream{toField ? ', then the customer' : ''}
      </div>
      <div className="tip-f">
        {!def.machineOnly && <span className="tip-state">{STATE_LABEL[state]}</span>}
        {r.mstatus !== 'ok' && <span className="tip-mstate">machine {MACH_LABEL[r.mstatus].toLowerCase()}</span>}
        {r.forecast != null && <span className="t-fc">breach in ~{r.forecast} min</span>}
        {inc && <span className="mono">{SCENARIO_BY_ID[inc.id].code}</span>}
      </div>
    </div>
  );
}

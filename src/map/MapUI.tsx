import { DOWNSTREAM, HALL_BY_ID, ORG, STATION_BY_ID } from '../data/plant';
import { SCENARIO_BY_ID } from '../data/scenarios';
import { camId, nodeState, useSim } from '../sim/store';
import { useUI } from '../sim/ui';
import { Icon } from '../components/Icon';
import { Sparkline } from '../components/Sparkline';
import { camera } from './camera';

export const STATE_LABEL = { ok: 'Nominal', warn: 'Degrading', alert: 'Below threshold', risk: 'Exposed downstream' } as const;

export function MapUI() {
  const selected = useUI((s) => s.selected);
  const supportOpen = useUI((s) => s.supportOpen);
  return (
    <div className={`map-ui-layer ${selected || supportOpen ? 'has-drawer' : ''}`}>
      <Crumbs />
      <Controls />
      <Tooltip />
    </div>
  );
}

function Crumbs() {
  const level = useUI((s) => s.level);
  const focus = useUI((s) => s.focusHall);
  const selected = useUI((s) => s.selected);
  const sel = selected ? STATION_BY_ID[selected] : null;
  const hall = sel ? HALL_BY_ID[sel.hall] : level === 'floor' && focus ? HALL_BY_ID[focus] : null;
  const toPlant = () => {
    useUI.getState().select(null);
    camera.setInset(0);
    camera.fitPlant();
  };
  return (
    <nav className="map-ui crumbs">
      <button className={!hall ? 'cur' : ''} onClick={toPlant}>{ORG.site}</button>
      {hall && (
        <>
          <span className="sep">/</span>
          <button className={!sel ? 'cur' : ''} onClick={() => camera.fitHall(hall.id)}>Hall {hall.id} · {hall.name}</button>
        </>
      )}
      {sel && (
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
        <button onClick={() => camera.zoomBy(1.5)} title="Zoom in"><Icon name="plus" /></button>
        <button onClick={() => camera.zoomBy(1 / 1.5)} title="Zoom out"><Icon name="minus" /></button>
        <button onClick={() => { useUI.getState().select(null); camera.setInset(0); camera.fitPlant(); }} title="Whole plant (F)"><Icon name="fit" /></button>
      </div>
      <div className="legend">
        <span><i className="lg lg-ok" />Nominal</span>
        <span><i className="lg lg-alert" />Below threshold</span>
        <span><i className="lg lg-risk" />Exposed downstream</span>
        <span><i className="lg lg-fc" />Breach predicted</span>
        <span><i className="lg lg-route" />Route of the flaw</span>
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
  const st = useSim((s) => s.st);
  const thr = useSim((s) => s.threshold);
  const incidents = useSim((s) => s.incidents);
  if (!hover) return null;
  const def = STATION_BY_ID[hover.id];
  if (!def) return null;
  const r = st[def.id];
  const state = nodeState(r);
  const inc = Object.values(incidents).find((i) => i.resolvedAt == null && SCENARIO_BY_ID[i.id].steps.some((x) => x.node === def.id));
  const feeds = [...DOWNSTREAM[def.id]].filter((n) => STATION_BY_ID[n]).length;
  const toField = DOWNSTREAM[def.id].has('CUST');
  const flipX = hover.x > window.innerWidth - 300;
  return (
    <div className={`map-ui tip st-${state}`} style={{ left: flipX ? hover.x - 266 : hover.x + 16, top: hover.y + 14 }}>
      <div className="tip-h">
        <span className="tip-name">{def.name}</span>
        <span className="mono dim">{camId(def)}</span>
      </div>
      <div className="tip-row">
        <div>
          <div className="tip-v mono">{r.conf.toFixed(3)}</div>
          <div className="tip-l">quality confidence</div>
        </div>
        <Sparkline data={r.hist.slice(-80)} threshold={thr} width={116} height={34} state={state} />
      </div>
      <div className="tip-reach">Feeds <b>{feeds}</b> {feeds === 1 ? 'station' : 'stations'} downstream{toField ? ', then the customer' : ''}</div>
      <div className="tip-f">
        <span className="tip-state">{STATE_LABEL[state]}</span>
        {r.forecast != null && <span className="t-fc">breach in ~{r.forecast} min</span>}
        {inc && <span className="mono">{SCENARIO_BY_ID[inc.id].code}</span>}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { CAMS, HALLS, HALL_BY_ID, STATIONS, STATION_BY_ID } from '../data/plant';
import type { Scenario } from '../data/scenarios';
import { SAVED_BEFORE_TODAY, activeIncidents, fmtClock, lostToday, plantMin, plantOEE, savedToday, useSim, type AlertItem, type IncidentRT } from '../sim/store';
import { fmtSEK } from '../sim/money';
import { STEP_LABEL, ZONES, atRisk, isHit, plantReach, stepStates } from '../sim/ripple';
import { useUI } from '../sim/ui';
import { Sparkline } from '../components/Sparkline';
import { Icon } from '../components/Icon';
import { camera } from '../map/camera';
import { selectStation } from '../map/dynamic';
import { useCameraCount, useInspectedCount } from '../sim/policy';

export { fmtSEK } from '../sim/money';

export function Rail() {
  const incidents = useSim((s) => s.incidents);
  const t = useSim((s) => s.t);
  const open = activeIncidents(incidents).filter(({ inc }) => t - inc.start > 4);
  const railOpen = useUI((s) => s.railOpen);
  return (
    <aside className={`rail ${railOpen ? 'open' : ''}`}>
      <PhoneBar />
      <Index />
      <Money />
      <ReachStrip />
      {open.map(({ inc, sc }) => (
        <Incident key={sc.id} sc={sc} inc={inc} />
      ))}
      <Events />
    </aside>
  );
}

/** Phones only: the three headline figures under the map. Tap to open the full panel. */
function PhoneBar() {
  const railOpen = useUI((s) => s.railOpen);
  const st = useSim((s) => s.st);
  const hist = useSim((s) => s.plantHist);
  const incidents = useSim((s) => s.incidents);
  const support = useSim((s) => s.support);
  const avoided = useSim((s) => s.avoided);
  const openList = activeIncidents(incidents);
  const risk = openList.reduce((a, { sc, inc }) => a + atRisk(sc, stepStates(sc, inc, st, support)), 0);
  const alerts = STATIONS.some((d) => st[d.id].status === 'alert' || st[d.id].mstatus === 'fault');
  return (
    <button className="m-bar" onClick={() => useUI.getState().setRailOpen(!railOpen)} aria-expanded={railOpen}>
      <div className={alerts ? 'bad' : ''}><b>{(hist[hist.length - 1] * 100).toFixed(1)}</b><span>quality index</span></div>
      <div className="good"><b>{fmtSEK(SAVED_BEFORE_TODAY + savedToday(st, avoided))}</b><span>SEK saved by QC</span></div>
      <div className={risk ? 'bad' : ''}><b>{fmtSEK(risk)}</b><span>SEK at risk now</span></div>
      <Icon name={railOpen ? 'down' : 'up'} size={16} />
    </button>
  );
}

/** What quality control is worth: the running total it has saved, then what is still in play. */
function Money() {
  const st = useSim((s) => s.st);
  const incidents = useSim((s) => s.incidents);
  const support = useSim((s) => s.support);
  const avoided = useSim((s) => s.avoided);
  const today = savedToday(st, avoided);
  const lost = lostToday(st);
  const open = activeIncidents(incidents);
  const risk = open.reduce((a, { sc, inc }) => a + atRisk(sc, stepStates(sc, inc, st, support)), 0);
  return (
    <section className="r-sec money">
      <header className="r-h">
        <h2>Saved through quality control</h2>
        <span>this year</span>
      </header>
      <div className="mny-v">{fmtSEK(SAVED_BEFORE_TODAY + today)}<small>SEK</small></div>
      <p className="mny-cap">
        <b>+{fmtSEK(today)}</b> today: flaws caught where they started instead of at the end of the line{avoided ? ', and incidents stopped before they spread' : ''}.
      </p>
      <dl className="kv">
        <div className={risk ? 'bad' : ''}>
          <dt>At risk right now</dt>
          <dd>{fmtSEK(risk)}<small>SEK</small></dd>
        </div>
        <div>
          <dt>Lost today</dt>
          <dd>{fmtSEK(lost)}<small>SEK</small></dd>
        </div>
      </dl>
    </section>
  );
}

function Index() {
  const hist = useSim((s) => s.plantHist);
  const units = useSim((s) => s.units);
  const alerts = useSim((s) => STATIONS.filter((d) => s.st[d.id].status === 'alert').length);
  const st = useSim((s) => s.st);
  const m = plantOEE(st);
  const faults = STATIONS.filter((d) => st[d.id].mstatus === 'fault').length;
  const qi = hist[hist.length - 1] * 100;
  const delta = qi - hist[0] * 100;
  const fpy = Math.min(99.4, 91.5 + (qi - 90) * 0.55);
  const cov = { cameras: useCameraCount(), inspected: useInspectedCount() };
  return (
    <section className="r-sec">
      <header className="r-h">
        <h2>Plant quality index</h2>
        <span>{cov.inspected} inspected · {cov.cameras} cameras</span>
      </header>
      <div className="idx">
        <div className={`idx-v ${alerts ? 'bad' : ''}`}>{qi.toFixed(1)}</div>
        <div className="idx-side">
          <Sparkline data={hist} width={128} height={30} state={alerts ? 'alert' : 'ok'} min={0.86} max={0.99} />
          <span className={`idx-d mono ${delta < -0.3 ? 'bad' : ''}`}>{delta >= 0 ? '+' : '−'}{Math.abs(delta).toFixed(1)} in 28 min</span>
        </div>
      </div>
      <dl className="kv">
        <div><dt>First-pass yield</dt><dd>{fpy.toFixed(1)}<small>%</small></dd></div>
        <div className={faults ? 'bad' : ''}><dt>OEE · {STATIONS.length} machines</dt><dd>{(m.oee * 100).toFixed(1)}<small>%</small></dd></div>
        <div className={faults ? 'bad' : ''}><dt>Machine health</dt><dd>{(m.health * 100).toFixed(1)}<small>%</small></dd></div>
        <div><dt>Units today</dt><dd>{Math.round(units).toLocaleString('sv-SE')}</dd></div>
      </dl>
    </section>
  );
}

/** Supply → six halls → field, in process order: how far today's flaws have travelled. */
export function ReachStrip({ bare = false }: { bare?: boolean }) {
  const st = useSim((s) => s.st);
  const incidents = useSim((s) => s.incidents);
  const support = useSim((s) => s.support);
  const open = activeIncidents(incidents).map(({ sc, inc }) => ({ sc, states: stepStates(sc, inc, st, support) }));
  const reach = plantReach(st, open);
  const strip = (
    <div className="reach">
      {ZONES.map((z) => (
        <div
          key={z.id}
          className={`rz z-${reach.zones[z.id]}`}
          title={z.label}
          onClick={() => {
            if (z.id === 'CUST') useUI.getState().setSupport(true);
            else if (z.id !== 'SUP') camera.fitHall(z.id);
          }}
        >
          <i />
          <span>{z.id.length === 1 ? z.id : z.label}</span>
        </div>
      ))}
    </div>
  );
  if (bare) return strip;
  const calm = reach.hit === 0 && reach.exposed === 0;
  return (
    <section className="r-sec">
      <header className="r-h">
        <h2>Reach</h2>
        <span>supply → field</span>
      </header>
      {strip}
      <p className="reach-line">
        {calm ? (
          <>No flaw is travelling. All {STATIONS.length} machines within limits.</>
        ) : (
          <>
            <b>{reach.hit}</b> {reach.hit === 1 ? 'machine' : 'machines'} affected, <b>{reach.exposed}</b> more exposed downstream, across <b>{reach.halls}</b> of {HALLS.length} halls.
          </>
        )}
      </p>
    </section>
  );
}

function Incident({ sc, inc }: { sc: Scenario; inc: IncidentRT }) {
  const st = useSim((s) => s.st);
  const support = useSim((s) => s.support);
  const t = useSim((s) => s.t);
  const states = stepStates(sc, inc, st, support);
  const frontier = states.reduce((a, s, i) => (isHit(s) ? i : a), 0);
  const [openStep, setOpenStep] = useState<number | null>(null);
  const shown = openStep ?? frontier;
  const age = Math.round(plantMin(t - inc.start));
  const focus = (i: number) => {
    setOpenStep(i);
    const node = sc.steps[i].node;
    if (STATION_BY_ID[node]) selectStation(node);
    else if (node === 'CUST') useUI.getState().setSupport(true);
    else {
      // the cause sits outside the fence: step back until the supply chain is in view
      useUI.getState().select(null);
      camera.setInset(0);
      camera.fitChain();
    }
  };
  return (
    <section className="r-sec inc">
      <header className="r-h">
        <h2 className="inc-code mono">{sc.code}</h2>
        <span>open {age} min</span>
      </header>
      <h3 className="inc-title">{sc.title}</h3>
      <ol className="chain">
        {sc.steps.map((step, i) => {
          const s = states[i];
          return (
            <li key={i} className={`cs-${s} ${i === shown ? 'open' : ''}`} onClick={() => focus(i)}>
              <i className="cm" />
              <div className="cr">
                <span className="ct">{step.title}</span>
                <span className="cl mono">{s === 'pending' ? step.lag : step.cause ? 'cause' : STEP_LABEL[s].toLowerCase()}</span>
              </div>
              {i === shown && (
                <p className="cw">
                  {step.what} <span className="mono dim">{step.lag}</span>
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <div className="inc-sum">
        <div><b>{fmtSEK(atRisk(sc, states))}</b><span>at risk now, of {fmtSEK(sc.impact.exposure)}</span></div>
        <div><b>{sc.impact.wip}</b><span>units in plant</span></div>
        <div><b>{sc.impact.field.toLocaleString('sv-SE')}</b><span>shipped</span></div>
      </div>
      <div className="inc-act">
        <button className="btn solid" onClick={() => useUI.getState().investigate(sc.id)}>Open case</button>
        <button className="btn line" onClick={() => useUI.getState().setPage('ripple')}>Ripple view <Icon name="right" size={12} /></button>
      </div>
    </section>
  );
}

const KIND: Record<AlertItem['kind'], string> = { critical: 'Breach', warning: 'Degrading', prediction: 'Predicted', resolved: 'Cleared', info: 'Note' };

function Events() {
  const alerts = useSim((s) => s.alerts);
  const [only, setOnly] = useState(false);
  const list = alerts.filter((a) => !only || a.kind === 'critical' || a.kind === 'prediction');
  return (
    <section className="r-sec events">
      <header className="r-h">
        <h2>Events</h2>
        <button className={`r-filter ${only ? 'on' : ''}`} onClick={() => setOnly(!only)}>{only ? 'breaches & predictions' : 'all'}</button>
      </header>
      <div className="ev-list">
        {list.length === 0 && <p className="empty">Nothing yet.</p>}
        {list.map((a) => {
          const def = a.station ? STATION_BY_ID[a.station] : null;
          return (
            <div key={a.id} className={`evr k-${a.kind}`} onClick={() => a.station && selectStation(a.station)}>
              <span className="ev-t mono">{fmtClock(a.clock).slice(0, 5)}</span>
              <div className="ev-m">
                <div className="ev-title"><i className="ev-k">{KIND[a.kind]}</i>{a.title}</div>
                <div className="ev-body">{a.body}{def ? ` · Hall ${def.hall} ${HALL_BY_ID[def.hall].short}` : ''}</div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

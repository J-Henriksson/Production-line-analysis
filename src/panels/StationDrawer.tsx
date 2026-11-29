import { Suspense, lazy } from 'react';
import { EXT_BY_ID, HALL_BY_ID, ORG, STATION_BY_ID, directNeighbors } from '../data/plant';
import { camId, components, incidentForStation, nodeState, oee, topDefect, useSim } from '../sim/store';
import { BLAST } from '../sim/ripple';
import { useUI } from '../sim/ui';
import { ConfidenceChart } from '../components/ConfidenceChart';
import { Icon } from '../components/Icon';
import { CameraFeed } from '../video/CameraFeed';
import { SensorFeed } from '../video/SensorFeed';
import { camera } from '../map/camera';
import { selectStation } from '../map/dynamic';
import { MACH_LABEL, STATE_LABEL } from '../map/MapUI';
import { METHOD_BY_ID, isCamera } from '../data/policy';
import { usePolicy, useThr } from '../sim/policy';
import { InspectionControls } from '../pages/Policy';

const StationTwin = lazy(() => import('../video/StationTwin'));

export function StationDrawer() {
  const selected = useUI((s) => s.selected);
  if (!selected) return null;
  return <Drawer key={selected} id={selected} />;
}

function Drawer({ id }: { id: string }) {
  const def = STATION_BY_ID[id];
  const r = useSim((s) => s.st[id]);
  const thr = useThr(id);
  const method = usePolicy((s) => s.plan[id]?.method ?? 'video');
  const m = METHOD_BY_ID[method];
  const incidents = useSim((s) => s.incidents);
  const media = useUI((s) => s.media);
  const state = nodeState(r);
  const sc = incidentForStation(id, incidents);
  const hall = HALL_BY_ID[def.hall];
  const nb = directNeighbors(id);
  const blast = BLAST.find((b) => b.id === id)!;
  const close = () => {
    useUI.getState().select(null);
    camera.setInset(0);
  };

  const defect = topDefect(id, incidents);
  const pBad = Math.max(0.004, 1 - r.conf);
  const classes = def.classes.map((c, i) => {
    if (i === 0) return { c, p: r.conf };
    const isTop = c === defect || (i === 1 && !def.classes.includes(defect));
    const share = isTop ? 0.72 : 0.28 / Math.max(1, def.classes.length - 2);
    return { c: isTop ? defect : c, p: pBad * share };
  });
  const defectRate = (r.defects / Math.max(1, r.inspected)) * 100;
  const comps = components(def, r);
  const o = oee(def, r);
  const solo = !!def.machineOnly; // a utility: no camera, no product
  const watched = !solo && method !== 'none';
  const cam = !solo && isCamera(method);

  return (
    <div className={`drawer st-${state}`}>
      <header className="dr-head">
        <div className="dr-code mono">{def.code}</div>
        <div className="dr-titles">
          <h2>{def.name}</h2>
          <p>Hall {hall.id} · {hall.name} · <span className="mono">{solo ? 'no camera' : cam ? camId(def) : m.label.toLowerCase()}</span></p>
        </div>
        {r.mstatus !== 'ok' && <span className="tag t-alert">Machine {MACH_LABEL[r.mstatus].toLowerCase()}</span>}
        {watched && <span className={`tag t-${state}`}>{STATE_LABEL[state]}</span>}
        {!solo && !watched && <span className="tag">Not inspected</span>}
        <button className="x" onClick={close} title="Close (Esc)"><Icon name="close" /></button>
      </header>

      <div className="dr-scroll">
        {!solo && <InspectionControls id={id} />}
        {watched && (<>
        {cam && (
        <div className="seg">
          <button className={media === 'camera' ? 'on' : ''} onClick={() => useUI.getState().setMedia('camera')}><Icon name="camera" /> Line camera</button>
          <button className={media === 'model' ? 'on' : ''} onClick={() => useUI.getState().setMedia('model')}><Icon name="cube" /> 3D model</button>
        </div>
        )}
        {cam && media === 'camera' ? (
          <CameraFeed stationId={id} mode={method === 'image' ? 'image' : 'video'} />
        ) : !cam ? (
          <SensorFeed stationId={id} method={method} />
        ) : (
          <Suspense fallback={<div className="twin"><div className="twin-stage" /></div>}>
            <StationTwin stationId={id} />
          </Suspense>
        )}

        <dl className="figs">
          <div className={`lead ${state === 'alert' ? 'bad' : ''}`}>
            <dt>{m.signal[0].toUpperCase() + m.signal.slice(1)}</dt>
            <dd className="mono">{r.conf.toFixed(3)}</dd>
            <small>alert below {thr.toFixed(2)}</small>
          </div>
          {method === 'video' ? (
            <div>
              <dt>Prediction error</dt>
              <dd className={`mono ${r.surprise > 0.4 ? 'bad' : ''}`}>{r.surprise.toFixed(2)}</dd>
              <small>video model</small>
            </div>
          ) : (
            <div>
              <dt>Method</dt>
              <dd className="mono">{m.short}</dd>
              <small>{m.label.toLowerCase()}</small>
            </div>
          )}
          <div>
            <dt>Defect rate</dt>
            <dd className="mono">{defectRate.toFixed(1)}<i>%</i></dd>
            <small>{r.defects} of {Math.round(r.inspected)} today</small>
          </div>
          <div>
            <dt>Throughput</dt>
            <dd className="mono">{def.uph}<i>/h</i></dd>
            <small>cycle {(3600 / def.uph).toFixed(1)} s</small>
          </div>
        </dl>

        <section className="sec">
          <header className="sec-h">
            <h3>Product · {m.signal}</h3>
            {r.forecast != null && <span className="tag t-fc">breach predicted in ~{r.forecast} min</span>}
          </header>
          <ConfidenceChart data={r.hist} threshold={thr} forecast={r.forecast} />
        </section>
        </>)}

        <section className="sec">
          <header className="sec-h">
            <h3>Machine</h3>
            <span>{MACH_LABEL[r.mstatus]}</span>
          </header>
          <dl className="figs mfigs">
            <div className={`lead ${r.mstatus !== 'ok' ? 'bad' : ''}`}>
              <dt>Health</dt>
              <dd className="mono">{(r.health * 100).toFixed(0)}<i>%</i></dd>
              <small>condition index</small>
            </div>
            <div>
              <dt>OEE</dt>
              <dd className="mono">{(o.oee * 100).toFixed(0)}<i>%</i></dd>
              <small>A × P × Q</small>
            </div>
            <div>
              <dt>Availability</dt>
              <dd className="mono">{(o.a * 100).toFixed(0)}<i>%</i></dd>
              <small>uptime this shift</small>
            </div>
            <div>
              <dt>Performance</dt>
              <dd className="mono">{(o.p * 100).toFixed(0)}<i>%</i></dd>
              <small>against ideal cycle</small>
            </div>
          </dl>
          <div className="comps">
            {comps.map((c) => (
              <div key={c.key} className={`cmp ${c.sev > 0.55 ? 'bad' : c.sev > 0.28 ? 'watch' : ''}`}>
                <span>{c.name}</span>
                <div className="bar"><div style={{ width: `${Math.max(2, c.sev * 100)}%` }} /></div>
                <span className="mono v">{c.value.toFixed(c.dp)} {c.unit}</span>
              </div>
            ))}
          </div>
        </section>

        {sc && (
          <section className="sec finding">
            <header className="sec-h">
              <h3>Finding</h3>
              <span className="mono">{sc.code}</span>
            </header>
            <h4>{sc.origin === id ? sc.rootCause.title : `Part of ${sc.short.toLowerCase()}, first seen at ${STATION_BY_ID[sc.origin].name}`}</h4>
            <p>{sc.rootCause.summary}</p>
            <div className="meter">
              <span>Root-cause confidence</span>
              <div className="bar"><div style={{ width: `${sc.rootCause.confidence * 100}%` }} /></div>
              <b className="mono">{Math.round(sc.rootCause.confidence * 100)}%</b>
            </div>
            <div className="row">
              <button className="btn solid" onClick={() => useUI.getState().investigate(sc.id)}>Open case</button>
              <button className="btn line" onClick={() => { close(); useUI.getState().setPins(true); camera.fitPlant(1000); }}>See the route on the plant</button>
            </div>
          </section>
        )}

        <section className="sec">
          <header className="sec-h">
            <h3>What this station touches</h3>
          </header>
          <p className="touch">
            A {solo ? 'fault' : 'flaw'} that starts here can reach <b>{blast.stations}</b> {blast.stations === 1 ? 'machine' : 'machines'}
            {blast.halls > 0 && <> in <b>{blast.halls}</b> other {blast.halls === 1 ? 'hall' : 'halls'}</>}
            {blast.field && <>, then the customer</>}.
          </p>
          <div className="links">
            <div>
              <div className="lk-h">Fed by</div>
              {nb.up.map((n) => <NodeRow key={n} id={n} />)}
            </div>
            <div>
              <div className="lk-h">Feeds</div>
              {nb.down.map((n) => <NodeRow key={n} id={n} />)}
            </div>
          </div>
        </section>

        {cam && (<>
        <section className="sec">
          <header className="sec-h"><h3>Defect classes, last {method === 'video' ? 'clip' : 'image'}</h3></header>
          <div className="classes">
            {classes.map(({ c, p }, i) => (
              <div key={c + i} className={`cls ${i > 0 && p > 0.05 ? 'bad' : ''}`}>
                <span className="mono">{c}</span>
                <div className="bar"><div style={{ width: `${Math.max(0.6, p * 100)}%` }} /></div>
                <span className="mono v">{p.toFixed(3)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="sec">
          <header className="sec-h"><h3>Model in production</h3><span>the design; in this demo the overlay is computed from pixel changes</span></header>
          <dl className="spec">
            {method === 'video' ? (<>
            <dt>Encoder</dt><dd>V-JEPA 2 video encoder, frozen. One shared endpoint for all cameras.</dd>
            <dt>Head</dt><dd>Attentive probe, {def.classes.length} classes plus a prediction-error score</dd>
            <dt>Trained on</dt><dd>1,240 h of unlabelled line video, 312 labelled clips</dd>
            <dt>Input</dt><dd>16 frames at 4 fps, 256 × 256</dd>
            <dt>Registered</dt><dd className="mono">{ORG.catalog}.models.video_{def.code.toLowerCase().replace(/-/g, '_')} v7</dd>
            </>) : (<>
            <dt>Model</dt><dd>Image classifier on one still per part, {def.classes.length} classes</dd>
            <dt>Trained on</dt><dd>About 400 labelled images from this station</dd>
            <dt>Input</dt><dd>One frame per part at hand-off, 384 × 384</dd>
            <dt>Registered</dt><dd className="mono">{ORG.catalog}.models.image_{def.code.toLowerCase().replace(/-/g, '_')} v3</dd>
            </>)}
            <dt>Writes to</dt><dd className="mono">{ORG.catalog}.vision.inference_events</dd>
          </dl>
        </section>
        </>)}
      </div>
    </div>
  );
}

function NodeRow({ id }: { id: string }) {
  const r = useSim((s) => s.st[id]);
  const def = STATION_BY_ID[id];
  if (!def) {
    const e = EXT_BY_ID[id as 'SUP' | 'CUST'];
    return (
      <button className="nrow" onClick={() => (id === 'CUST' ? useUI.getState().setSupport(true) : camera.fitPlant())}>
        <i className="nd st-ok" />
        <span>{e?.name ?? id}</span>
      </button>
    );
  }
  const state = nodeState(r);
  return (
    <button className="nrow" onClick={() => selectStation(id)}>
      <i className={`nd st-${state}`} />
      <span>{def.name}</span>
      <b className="mono">{r.conf.toFixed(2)}</b>
    </button>
  );
}

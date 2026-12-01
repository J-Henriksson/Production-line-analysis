// How one station is watched. The tabs pick the method, and the view under them is that method's
// own: a live clip for the video model, one still per part for the image model, a run chart for a
// sensor, a spectrogram for the acoustic model, the sampled belt for an inspector, and the parts
// going by unchecked when nothing looks at them.

import { Suspense, lazy } from 'react';
import { METHODS, METHOD_BY_ID, isCamera, type Method } from '../data/policy';
import { thrOf, usePolicy } from '../sim/policy';
import { useUI } from '../sim/ui';
import { Icon, type IconName } from '../components/Icon';
import { CameraFeed } from '../video/CameraFeed';
import { MethodStage } from '../video/MethodViews';

const StationTwin = lazy(() => import('../video/StationTwin'));

const GLYPH: Record<Method, IconName> = { video: 'camera', image: 'still', sensor: 'gauge', acoustic: 'wave', manual: 'eye', none: 'off' };
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);

export function Inspection({ id }: { id: string }) {
  const p = usePolicy((s) => s.plan[id]);
  const thr = usePolicy((s) => thrOf(id, s));
  const offset = usePolicy((s) => s.offset);
  const media = useUI((s) => s.media);
  if (!p) return null;
  const { setMethod, setStation } = usePolicy.getState();
  const { setMedia, setPage } = useUI.getState();
  const m = METHOD_BY_ID[p.method];
  // choosing a method always lands on that method's own view
  const pick = (method: Method) => {
    setMedia('camera');
    setMethod(id, method);
  };
  return (
    <section className="sec insp">
      <header className="sec-h">
        <h3>Inspection · {m.label.toLowerCase()}</h3>
        <button className="lnk" onClick={() => setPage('plan')}>Whole plan</button>
      </header>
      <div className="mtabs" role="tablist" aria-label="Inspection method">
        {METHODS.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === p.method} className={x.id === p.method ? 'on' : ''} onClick={() => pick(x.id)} title={x.label}>
            <Icon name={GLYPH[x.id]} size={13} />
            <span>{x.tab}</span>
          </button>
        ))}
      </div>
      <div className="insp-view" role="tabpanel">
        {!isCamera(p.method) ? (
          <MethodStage key={p.method} id={id} method={p.method} />
        ) : media === 'model' ? (
          <div className="twin-wrap">
            <Suspense fallback={<div className="twin"><div className="twin-stage" /></div>}>
              <StationTwin stationId={id} />
            </Suspense>
            <button className="twin-back" onClick={() => setMedia('camera')}><Icon name="camera" size={13} /> Back to the camera</button>
          </div>
        ) : (
          <CameraFeed key={p.method} stationId={id} mode={p.method === 'image' ? 'image' : 'video'} onTwin={() => setMedia('model')} />
        )}
      </div>
      <div className="insp-foot">
        <p className="insp-note">
          <b>Sees</b> {lower(m.sees)}.{m.misses !== '—' && <> <b>Misses</b> {lower(m.misses)}.</>}
          {offset !== 0 && p.method !== 'none' && <> Running at <b className="mono">{thr.toFixed(2)}</b> with the plant-wide shift.</>}
        </p>
        <label>
          <span>Alert below</span>
          <input
            type="number" min={0.5} max={0.99} step={0.01} value={p.threshold.toFixed(2)} disabled={p.method === 'none'}
            onChange={(e) => setStation(id, { threshold: Math.max(0.5, Math.min(0.99, Number(e.target.value))) })}
          />
        </label>
      </div>
    </section>
  );
}

import { useEffect, useRef } from 'react';
import { STATION_BY_ID, worldPos } from '../data/plant';
import { useUI } from '../sim/ui';
import { CameraFeed } from '../video/CameraFeed';
import { usePolicy } from '../sim/policy';
import { camera } from './camera';
import { camRect } from './dynamic';

/** At machine altitude the camera of the machine under the centre of the view plays live, in place on the drawing. */
export function MachineCam() {
  const level = useUI((s) => s.level);
  const id = useUI((s) => s.focusStation);
  const inSheet = useUI((s) => s.selected === s.focusStation && s.media === 'camera');
  const method = usePolicy((s) => (id ? s.plan[id]?.method : undefined));
  const ref = useRef<HTMLDivElement>(null);
  const def = id ? STATION_BY_ID[id] : null;
  // the open station sheet already shows this camera at full size
  // only a camera has a picture to show; sensor, acoustic and manual stations show their reading in the sheet
  const show = level === 'machine' && !!def && !def.machineOnly && !inSheet && (method === 'video' || method === 'image');

  useEffect(() => {
    if (!show || !id) return;
    const p = worldPos(id);
    const r = camRect(p.x, p.y);
    return camera.subscribe(() => {
      const el = ref.current;
      if (!el) return;
      const vb = camera.viewBox();
      const k = camera.cam.k;
      el.style.transform = `translate(${((r.x - vb.x) * k).toFixed(1)}px, ${((r.y - vb.y) * k).toFixed(1)}px)`;
      el.style.width = `${(r.w * k).toFixed(1)}px`;
      el.style.height = `${(r.h * k).toFixed(1)}px`;
      el.style.opacity = camera.bands.machine.toFixed(2);
    });
  }, [show, id]);

  if (!show || !id) return null;
  return (
    <div ref={ref} className="mcam">
      <CameraFeed key={`${id}-${method}`} stationId={id} compact mode={method === 'image' ? 'image' : 'video'} />
    </div>
  );
}

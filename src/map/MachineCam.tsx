import { useEffect, useRef } from 'react';
import { STATIONS, worldPos } from '../data/plant';
import { isCamera } from '../data/policy';
import { useUI } from '../sim/ui';
import { CameraFeed } from '../video/CameraFeed';
import { usePolicy } from '../sim/policy';
import { camera } from './camera';
import { camRect } from './dynamic';

/**
 * Zoomed into a hall, every camera in it plays live, in place on its machine's card. Each clip keeps
 * step with the belt under it: a part reaching the machine on the drawing is the next part coming
 * into its picture.
 */
export function MachineCam() {
  const cards = useUI((s) => s.cards);
  const hall = useUI((s) => s.focusHall);
  // the open station sheet already shows that camera at full size
  const inSheet = useUI((s) => (s.media === 'camera' ? s.selected : null));
  const plan = usePolicy((s) => s.plan);
  if (!cards || !hall) return null;
  // only a camera has a picture; sensor, acoustic and manual stations draw their instrument on the card itself
  const cams = STATIONS.filter((d) => d.hall === hall && !d.machineOnly && d.id !== inSheet && isCamera(plan[d.id]?.method ?? 'none'));
  return (
    <>
      {cams.map((d) => (
        <Tile key={`${d.id}-${plan[d.id].method}`} id={d.id} image={plan[d.id].method === 'image'} />
      ))}
    </>
  );
}

function Tile({ id, image }: { id: string; image: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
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
      el.style.opacity = camera.bands.cards.toFixed(2);
    });
  }, [id]);
  return (
    <div ref={ref} className="mcam">
      <CameraFeed stationId={id} compact mode={image ? 'image' : 'video'} />
    </div>
  );
}

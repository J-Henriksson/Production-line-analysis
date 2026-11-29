// The line camera (or this device's camera) with the model's attention drawn
// on top. The overlay is computed from the pixels themselves: each patch is
// compared with what the last frames predicted for it, and the patches that
// deviate are marked. That is the "prediction error" a video model reports.

import { useEffect, useRef, useState } from 'react';
import { STATION_BY_ID } from '../data/plant';
import { FEEDS, feedManifest, feedUrl, type FeedMeta } from '../data/feeds';
import { camId, fmtClock, topDefect, useSim } from '../sim/store';
import { Icon } from '../components/Icon';
import { useUI } from '../sim/ui';

const GW = 32;
const GH = 18;
const N = GW * GH;
const W = 960;
const H = 540;
const TRACE = 96;

type Source = 'line' | 'device';

/** video: the live clip and the motion overlay. image: one still per part, judged on its own. */
export type FeedMode = 'video' | 'image';

/** How often the image model gets a new picture: one per part passing the camera. */
const SHOT_MS = 2400;

interface Shot {
  n: number;
  url: string;
  ok: boolean;
  label: string;
  score: number;
}

export function CameraFeed({ stationId, compact = false, mode = 'video' }: { stationId: string; compact?: boolean; mode?: FeedMode }) {
  const def = STATION_BY_ID[stationId];
  const feed = FEEDS[stationId];
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const traceRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const confRef = useRef<HTMLSpanElement>(null);
  const stillRef = useRef<HTMLCanvasElement>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const shotsRef = useRef<Shot[]>([]);
  shotsRef.current = shots;
  const [source, setSource] = useState<Source>('line');
  const [marks, setMarks] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [meta, setMeta] = useState<FeedMeta | null>(null);
  const theme = useUI((s) => s.theme);
  const opts = useRef({ marks, source, mode });
  opts.current = { marks, source, mode };
  const flip = source === 'line' && !!feed?.flip;

  useEffect(() => {
    let live = true;
    feedManifest().then((m) => live && setMeta(m[feed?.key] ?? null));
    return () => {
      live = false;
    };
  }, [feed?.key]);

  // attach the picture source
  useEffect(() => {
    const v = videoRef.current!;
    setProblem(null);
    if (source === 'device') {
      let stream: MediaStream | null = null;
      let dead = false;
      if (!navigator.mediaDevices?.getUserMedia) {
        setProblem('This browser cannot open a camera here.');
        return;
      }
      navigator.mediaDevices
        .getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'environment' }, audio: false })
        .then((s) => {
          if (dead) return s.getTracks().forEach((t) => t.stop());
          stream = s;
          v.srcObject = s;
          v.play().catch(() => {});
        })
        .catch(() => setProblem('Camera permission was not granted.'));
      return () => {
        dead = true;
        stream?.getTracks().forEach((t) => t.stop());
        v.srcObject = null;
      };
    }
    if (!feed) {
      setProblem('No picture from this camera.');
      return;
    }
    v.srcObject = null;
    v.src = feedUrl(feed.key, 'mp4');
    v.poster = feedUrl(feed.key, 'jpg');
    const seek = () => {
      if (feed.offset && v.duration > feed.offset) v.currentTime = feed.offset;
      v.play().catch(() => {});
    };
    const fail = () => setProblem('No picture from this camera. Switch to the 3D model.');
    v.addEventListener('loadedmetadata', seek, { once: true });
    v.addEventListener('error', fail, { once: true });
    return () => {
      v.removeEventListener('loadedmetadata', seek);
      v.removeEventListener('error', fail);
      v.removeAttribute('src');
      v.load();
    };
  }, [source, feed]);

  // analysis + overlay loop
  useEffect(() => {
    const v = videoRef.current!;
    const ctx = overlayRef.current!.getContext('2d')!;
    const tctx = traceRef.current?.getContext('2d') ?? null;
    const css = getComputedStyle(document.documentElement);
    const inkC = css.getPropertyValue('--ink').trim();
    const redC = css.getPropertyValue('--red').trim();
    const small = document.createElement('canvas');
    small.width = GW;
    small.height = GH;
    const sctx = small.getContext('2d', { willReadFrequently: true })!;
    const expect = new Float32Array(N); // what the last frames predict for each patch
    const err = new Float32Array(N); // smoothed deviation from that prediction
    const trace: number[] = [];
    let primed = false;
    let box = { x: 0.5, y: 0.5, w: 0.3, h: 0.36 };
    let raf = 0;
    let last = 0;
    let lastShot = -Infinity;
    let shotN = 1000 + Math.floor(Math.random() * 8000);
    let shotAlert = false;
    const thumb = document.createElement('canvas');
    thumb.width = 192;
    thumb.height = 108;
    const thctx = thumb.getContext('2d')!;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 80) return;
      last = now;
      const s = useSim.getState();
      const r = s.st[def.id];
      const image = opts.current.mode === 'image';
      // image model: a new still per part; the verdict belongs to that still, not to the live clip
      if (image && v.readyState >= 2 && v.videoWidth && now - lastShot > SHOT_MS) {
        lastShot = now;
        shotN++;
        const still = stillRef.current;
        const sctx2 = still?.getContext('2d');
        if (still && sctx2) {
          sctx2.save();
          if (flip) {
            sctx2.translate(W, 0);
            sctx2.scale(-1, 1);
          }
          sctx2.drawImage(v, 0, 0, W, H);
          sctx2.restore();
          thctx.drawImage(still, 0, 0, thumb.width, thumb.height);
        }
        // whether this part is flagged: the station's defect share, so a drifting station flags more of them
        const pBad = Math.min(0.9, Math.max(0.01, (def.baseline - r.conf) * 3.2 + (1 - def.baseline)));
        shotAlert = Math.random() < pBad;
        const label = shotAlert ? topDefect(def.id, s.incidents) : def.classes[0];
        const score = shotAlert ? 0.6 + Math.random() * 0.35 : Math.min(0.99, r.conf + Math.random() * 0.02);
        const url = thumb.toDataURL('image/jpeg', 0.6);
        setShots((x) => [{ n: shotN, url, ok: !shotAlert, label, score }, ...x].slice(0, 6));
      }
      const alert = image ? shotAlert : r.status === 'alert';
      const gain = 1 + Math.max(0, def.baseline - r.conf) * 9;
      if (clockRef.current) clockRef.current.textContent = fmtClock(s.clock0 + s.t * 1000 + (now % 500), true);
      if (confRef.current) confRef.current.textContent = r.conf.toFixed(3);

      let mean = 0;
      if (v.readyState >= 2 && v.videoWidth) {
        try {
          sctx.drawImage(v, 0, 0, GW, GH);
          const px = sctx.getImageData(0, 0, GW, GH).data;
          for (let i = 0; i < N; i++) {
            const lum = px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114;
            if (!primed) expect[i] = lum;
            const d = Math.abs(lum - expect[i]);
            expect[i] = expect[i] * 0.86 + lum * 0.14;
            err[i] = err[i] * 0.62 + d * 0.38;
            mean += err[i];
          }
          primed = true;
          mean /= N;
        } catch {
          /* frame not readable yet */
        }
      }

      // where the error concentrates
      let sw = 0;
      let cx = 0;
      let cy = 0;
      for (let i = 0; i < N; i++) {
        const w = err[i] * err[i];
        sw += w;
        cx += w * ((i % GW) + 0.5);
        cy += w * (Math.floor(i / GW) + 0.5);
      }
      // start from where the part is known to sit, then lean toward where the error is
      const subj = meta?.subject;
      let target = subj ? { x: subj.x + subj.w / 2, y: subj.y + subj.h / 2, w: subj.w, h: subj.h } : { x: 0.5, y: 0.52, w: 0.34, h: 0.42 };
      if (flip) target.x = 1 - target.x;
      if (sw > 1) {
        let mx = cx / sw / GW;
        const my = cy / sw / GH;
        if (flip) mx = 1 - mx;
        const k = subj ? 0.22 : 0.8;
        target = { x: target.x * (1 - k) + mx * k, y: target.y * (1 - k) + my * k, w: target.w, h: target.h };
      }
      box = { x: box.x + (target.x - box.x) * 0.12, y: box.y + (target.y - box.y) * 0.12, w: box.w + (target.w - box.w) * 0.1, h: box.h + (target.h - box.h) * 0.1 };

      // draw
      ctx.clearRect(0, 0, W, H);
      if (opts.current.marks) {
        const cw = W / GW;
        if (!image) {
        const ch = H / GH;
        const scale = Math.max(6, mean * 3.2);
        // when the station is drifting, the error gathers on the part itself
        const pull = Math.min(1, Math.max(0, def.baseline - r.conf) * 5);
        const sgx = box.x * GW;
        const sgy = box.y * GH;
        const sig = Math.max(2.4, box.w * GW * 0.34);
        for (let i = 0; i < N; i++) {
          const gx = flip ? GW - 1 - (i % GW) : i % GW;
          const gy = Math.floor(i / GW);
          const near = Math.exp(-((gx + 0.5 - sgx) ** 2 + (gy + 0.5 - sgy) ** 2) / (2 * sig * sig));
          const live = (err[i] / scale) * gain;
          const val = live * (1 - pull * 0.75) + pull * near * (1.25 + live * 0.5 + Math.sin(now / 240 + i * 1.7) * 0.2);
          const floor = alert ? 0.5 : 0.5 + (1 - pull) * 0.35;
          if (val < floor) continue;
          const a = Math.min(1, val - floor);
          const x = gx * cw;
          const y = gy * ch;
          ctx.fillStyle = alert ? `rgba(226,38,28,${0.16 + a * 0.4})` : pull > 0.25 ? `rgba(226,38,28,${0.08 + a * 0.26})` : `rgba(255,255,255,${0.05 + a * 0.15})`;
          ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
        }
        }
        const bw = Math.min(0.62, Math.max(0.2, box.w)) * W;
        const bh = Math.min(0.72, Math.max(0.24, box.h)) * H;
        const bx = Math.min(W - bw - 14, Math.max(14, box.x * W - bw / 2));
        const by = Math.min(H - bh - 60, Math.max(64, box.y * H - bh / 2));
        const c = alert ? '#e2261c' : '#ffffff';
        const L = 22;
        ctx.strokeStyle = c;
        ctx.lineWidth = alert ? 3 : 2;
        ctx.beginPath();
        for (const [px, py, dx, dy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]] as const) {
          ctx.moveTo(px + dx * L, py);
          ctx.lineTo(px, py);
          ctx.lineTo(px, py + dy * L);
        }
        ctx.stroke();
        const latest = image ? shotsRef.current[0] : null;
        const label = latest ? latest.label : alert ? topDefect(def.id, s.incidents) : def.classes[0];
        const score = latest ? latest.score : alert ? Math.min(0.97, 1 - r.conf + 0.38) : r.conf;
        const text = `${label}  ${score.toFixed(2)}`;
        ctx.font = "600 19px 'IBM Plex Mono', ui-monospace, monospace";
        const tw = ctx.measureText(text).width + 18;
        ctx.fillStyle = alert ? '#e2261c' : 'rgba(12,14,16,0.72)';
        ctx.fillRect(bx, by - 30, tw, 26);
        ctx.fillStyle = '#fff';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, bx + 9, by - 16.5);
      }

      if (image) return;
      // error trace under the picture
      trace.push(Math.min(1, (mean / 14) * gain));
      if (trace.length > TRACE) trace.shift();
      const tc = traceRef.current;
      if (!tc || !tctx) return;
      const tw = tc.width;
      const th = tc.height;
      tctx.clearRect(0, 0, tw, th);
      const bwid = tw / TRACE;
      for (let i = 0; i < trace.length; i++) {
        const hgt = Math.max(1.5, trace[i] * (th - 2));
        tctx.fillStyle = trace[i] > 0.55 ? redC : inkC;
        tctx.fillRect((TRACE - trace.length + i) * bwid, th - hgt, Math.max(1, bwid - 1.5), hgt);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [def, meta, flip, theme, mode]);

  if (compact) {
    return (
      <div className={`feed-pic compact ${mode === 'image' ? 'img' : ''}`}>
        <video ref={videoRef} muted loop playsInline autoPlay className={flip ? 'flip' : ''} />
        {mode === 'image' && <canvas ref={stillRef} className="still" width={W} height={H} />}
        <canvas ref={overlayRef} width={W} height={H} />
        <div className="feed-hud tl mono">
          <b>{camId(def)}</b>
          {mode === 'image' ? <span>image {shots[0]?.n ?? '…'}</span> : <><i className="rec" /><span ref={clockRef} /></>}
        </div>
        <div className="feed-hud bl mono">
          <span>conf</span>
          <b ref={confRef} />
        </div>
        {problem && <div className="feed-msg">{problem}</div>}
      </div>
    );
  }

  return (
    <div className="feed">
      <div className={`feed-pic ${mode === 'image' ? 'img' : ''}`} ref={wrapRef}>
        <video ref={videoRef} muted loop playsInline autoPlay className={flip ? 'flip' : ''} />
        {mode === 'image' && <canvas ref={stillRef} className="still" width={W} height={H} />}
        <canvas ref={overlayRef} width={W} height={H} />
        <div className="feed-hud tl mono">
          <b>{camId(def)}</b>
          <span>{source === 'device' ? 'device camera' : mode === 'image' ? 'image model · one still per part' : def.code}</span>
        </div>
        <div className="feed-hud tr mono">
          {mode === 'image' ? <span>image {shots[0]?.n ?? '…'}</span> : <><i className="rec" /><span ref={clockRef} /></>}
        </div>
        <div className="feed-hud bl mono">
          <span>conf</span>
          <b ref={confRef} />
        </div>
        {problem && <div className="feed-msg">{problem}</div>}
        <div className="feed-tools">
          <button className={marks ? 'on' : ''} onClick={() => setMarks((x) => !x)} title="Show what the model is looking at">Model view</button>
          <button className={source === 'device' ? 'on' : ''} onClick={() => setSource((x) => (x === 'line' ? 'device' : 'line'))} title="Point this device's camera at a part and run the same overlay on it">
            {source === 'device' ? 'Back to line' : 'Use my camera'}
          </button>
          <button onClick={() => wrapRef.current?.requestFullscreen?.()} title="Fullscreen"><Icon name="expand" size={13} /></button>
        </div>
      </div>
      {mode === 'image' ? (
        <div className="feed-shots">
          <span className="ff-l">Last images<small className="mono">one per part · judged one at a time</small></span>
          <ol>
            {shots.map((x) => (
              <li key={x.n} className={x.ok ? '' : 'bad'}>
                <img src={x.url} alt="" />
                <span className="mono">{x.ok ? 'pass' : x.label}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="feed-foot">
          <span className="ff-l">Prediction error<small className="mono">per frame · 32×18 patches</small></span>
          <canvas ref={traceRef} width={TRACE * 4} height={26} />
        </div>
      )}
    </div>
  );
}

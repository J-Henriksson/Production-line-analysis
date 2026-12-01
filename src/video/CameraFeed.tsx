// The line camera (or this device's camera) with the model's reading drawn on top.
//
// The clip runs at the pace of the line. Each part that reaches the station on the map starts the
// next part's stretch of footage, faster or slower as the station's throughput asks, and the clip
// waits on its last frame when the next part is not due yet.
//
// The classification window is drawn where the part is in that frame: public/feeds/tracks.json
// says where, clip by clip. So the window sits on the part and nowhere else, there is none when no
// part is in view, and a flagged part gets a second, smaller window on the flaw itself.
//
//   video  the live clip, the motion the model did not expect (computed from the pixels), and a trace of that error
//   image  one still per part, taken as it passes; the verdict belongs to the still, not to the clip

import { useEffect, useRef, useState } from 'react';
import { STATION_BY_ID } from '../data/plant';
import { FEEDS, feedManifest, feedTracks, feedUrl, type ClipObject, type ClipTrack, type FeedMeta } from '../data/feeds';
import { camId, fmtClock, topDefect, useSim } from '../sim/store';
import { lineClock, unitAt, unitRand, unitVerdict, type Unit } from '../sim/line';
import { Icon } from '../components/Icon';
import { useUI } from '../sim/ui';

const GW = 32;
const GH = 18;
const N = GW * GH;
const W = 960;
const H = 540;
const TRACE = 96;
const RED = '#e2261c';
/** The clip never runs slower or faster than this to keep up with the line; past that it waits, or cuts to the next part. */
const SLOWEST = 0.75;
const FASTEST = 3;

type Source = 'line' | 'device';

/** video: the live clip and the motion overlay. image: one still per part, judged on its own. */
export type FeedMode = 'video' | 'image';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** One part in the picture: where it is, where a flaw on it would be marked, and which part of the shift it is. */
interface Seen {
  box: Box;
  spot: Box;
  unit: number;
  /** What the verdict is filed under: the part's number, apart for each of several parts that came in together. */
  id: number;
}
interface Verdict {
  ok: boolean;
  label: string;
  score: number;
}
interface Shot extends Verdict {
  n: number;
  url: string;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mod = (v: number, m: number) => ((v % m) + m) % m;
/** Shortest way from one clip time to another, round the loop. */
const lag = (to: number, from: number, D: number) => {
  const d = mod(to - from, D);
  return d > D / 2 ? d - D : d;
};

// ---------------------------------------------------------------------------
// The clip, cut into one stretch per part
// ---------------------------------------------------------------------------

interface Plan {
  D: number;
  c: number; // parts per loop of the clip
  start: number; // the stretch this station starts on, so stations sharing a clip are out of step
  segs: { a: number; len: number }[];
  /** Seconds into each stretch at which its part is best in view: when the image model takes its still. */
  shot: number[];
  /** `seg`: the stretch a part came in on. `ord`: its place among those in view with it from the same one. `wide`: in view all clip long, so it is whichever part the line is on. */
  objects: (ClipObject & { seg: number; ord: number; wide: boolean })[];
  segOf: (t: number) => number;
  /** Stretches of clean footage and of footage with a marked defect, when the clip has both. */
  clean: number[];
  marked: number[];
}

function planClip(track: ClipTrack | null, D: number, offset: number): Plan {
  const units = (track?.units?.length ? track.units : [0]).filter((t) => t < D - 0.3).sort((a, b) => a - b);
  if (!units.length) units.push(0);
  const c = units.length;
  // a clip of one continuous operation is simply started somewhere else
  const shift = c === 1 ? offset % D : 0;
  let start = 0;
  if (c > 1) units.forEach((t, i) => t <= offset && (start = i));
  const segs = units.map((t, i) => ({ a: mod(t + shift, D), len: (i + 1 < c ? units[i + 1] : units[0] + D) - t }));
  const segOf = (t: number) => {
    let k = c - 1; // before the first unit is the tail of the last
    for (let i = 0; i < c; i++) if (units[i] <= t) k = i;
    return k;
  };
  const objects: Plan['objects'] = [];
  for (const o of track?.objects ?? []) {
    if (!o.keys?.length) continue;
    const t0 = o.keys[0][0];
    const t1 = o.keys[o.keys.length - 1][0];
    const seg = segOf(t0 + Math.min(0.3, (t1 - t0) * 0.2));
    const wide = t1 - t0 > D * 0.8;
    // parts in view together are different parts; one after another on the same stretch is the same part seen again
    const taken = objects.filter((x) => !x.wide && x.seg === seg && x.keys[0][0] < t1 - 0.05 && x.keys[x.keys.length - 1][0] > t0 + 0.05).map((x) => x.ord);
    let ord = 0;
    while (!wide && taken.includes(ord)) ord++;
    objects.push({ ...o, seg, wide, ord });
  }
  const marked = (track?.flaw ?? []).filter((i) => i >= 0 && i < c);
  const clean = marked.length ? segs.map((_, i) => i).filter((i) => !marked.includes(i)) : [];
  const shot = segs.map((sg, i) => {
    let best = -1;
    let at = sg.len * 0.5;
    for (const o of objects) {
      for (const [t, x, y, w, h] of o.keys) {
        if ((o.wide ? segOf(t) : o.seg) !== i) continue;
        const p = mod(t - sg.a, D);
        if (p > sg.len) continue;
        const whole = x > 0.02 && y > 0.02 && x + w < 0.98 && y + h < 0.98;
        const score = w * h * (whole ? 1 : 0.4) - Math.abs(p / sg.len - 0.5) * 0.002;
        if (score > best) {
          best = score;
          at = p;
        }
      }
    }
    return at;
  });
  return { D, c, start, segs, shot, objects, segOf, clean, marked: clean.length ? marked : [] };
}

/** Where a tracked part is at clip time `t`, or null when it is not in the picture. */
function boxAt(o: ClipObject, t: number): Box | null {
  const k = o.keys;
  if (t < k[0][0] - 0.02 || t > k[k.length - 1][0] + 0.02) return null;
  let i = 0;
  while (i < k.length - 2 && k[i + 1][0] <= t) i++;
  const a = k[i];
  const b = k[Math.min(k.length - 1, i + 1)];
  const f = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0;
  return { x: a[1] + (b[1] - a[1]) * f, y: a[2] + (b[2] - a[2]) * f, w: a[3] + (b[3] - a[3]) * f, h: a[4] + (b[4] - a[4]) * f };
}

export function CameraFeed({ stationId, compact = false, mode = 'video', onTwin }: { stationId: string; compact?: boolean; mode?: FeedMode; onTwin?: () => void }) {
  const def = STATION_BY_ID[stationId];
  const feed = FEEDS[stationId];
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const traceRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const confRef = useRef<HTMLElement>(null);
  const unitRef = useRef<HTMLSpanElement>(null);
  const stillRef = useRef<HTMLCanvasElement>(null);
  const [shots, setShots] = useState<Shot[]>([]);
  const [source, setSource] = useState<Source>('line');
  const [marks, setMarks] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [clip, setClip] = useState<{ meta: FeedMeta | null; track: ClipTrack | null } | null>(null);
  const theme = useUI((s) => s.theme);
  const opts = useRef({ marks, source });
  opts.current = { marks, source };
  const flip = source === 'line' && !!feed?.flip;
  const image = mode === 'image';

  useEffect(() => {
    let live = true;
    Promise.all([feedManifest(), feedTracks()]).then(([m, t]) => live && setClip({ meta: m[feed?.key] ?? null, track: t[feed?.key] ?? null }));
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
          v.playbackRate = 1;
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
    const fail = () => setProblem('No picture from this camera.');
    v.addEventListener('error', fail, { once: true });
    return () => {
      v.removeEventListener('error', fail);
      v.removeAttribute('src');
      v.load();
    };
  }, [source, feed]);

  // the line, the pixels and the overlay
  useEffect(() => {
    const v = videoRef.current!;
    const canvas = overlayRef.current!;
    const ctx = canvas.getContext('2d')!;
    const tctx = traceRef.current?.getContext('2d') ?? null;
    const css = getComputedStyle(document.documentElement);
    const inkC = css.getPropertyValue('--ink').trim();
    const ruleC = css.getPropertyValue('--rule').trim();
    const redC = css.getPropertyValue('--red').trim();

    const small = document.createElement('canvas');
    small.width = GW;
    small.height = GH;
    const sctx = small.getContext('2d', { willReadFrequently: true })!;
    const expect = new Float32Array(N); // what the last frames predict for each patch
    const err = new Float32Array(N); // smoothed deviation from that prediction
    const trace: { e: number; tick: boolean }[] = [];
    let primed = false;
    let mean = 0;

    let plan: Plan | null = null;
    const getPlan = () => {
      if (plan || !clip) return plan;
      const D = clip.meta?.duration ?? (Number.isFinite(v.duration) ? v.duration : 0);
      if (D > 0) plan = planClip(clip.track, D, feed?.offset ?? 0);
      return plan;
    };

    // the frame that is on screen, not the one being decoded
    let frameT: number | null = null;
    let vfc = 0;
    const onFrame: VideoFrameRequestCallback = (_, md) => {
      frameT = md.mediaTime;
      vfc = v.requestVideoFrameCallback(onFrame);
    };
    if ('requestVideoFrameCallback' in v) vfc = v.requestVideoFrameCallback(onFrame);

    // a cut in the footage (the loop coming round, a jump to the next part) is not something the model failed to predict
    const reprime = () => (primed = false);
    v.addEventListener('seeked', reprime);

    // off screen (a card panned out of view): stop decoding and drawing
    let seen = true;
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (!seen && !v.paused) v.pause();
    });
    io.observe(canvas);

    const verdicts = new Map<number, Verdict>();
    const judge = (n: number): Verdict => {
      let j = verdicts.get(n);
      if (!j) {
        const s = useSim.getState();
        const r = s.st[def.id];
        const vd = unitVerdict(def, n, r.conf);
        const flaws = def.classes.slice(1);
        // an open incident here names the flaw; otherwise it is one of the station's usual ones
        const flaw = r.effect > 0.02 || !flaws.length ? topDefect(def.id, s.incidents) : flaws[Math.floor(unitRand(def.id, n, 5) * flaws.length)];
        j = { ...vd, label: vd.ok ? def.classes[0] : flaw };
        verdicts.set(n, j);
        if (verdicts.size > 60) verdicts.delete(verdicts.keys().next().value!);
      }
      return j;
    };

    /** Where the clip should be for the part at the station now. */
    const aim = (p: Plan, u: Unit) => {
      // footage that shows a marked defect is kept for the parts the station flags
      const pool = p.marked.length ? (judge(u.n).ok ? p.clean : p.marked) : null;
      const i = pool ? pool[mod(u.n + p.start, pool.length)] : mod(u.n + p.start, p.c);
      const sg = p.segs[i];
      const rate = u.rate > 0 ? clamp(sg.len * u.rate, SLOWEST, FASTEST) : SLOWEST;
      const run = u.rate > 0 ? (u.f / u.rate) * rate : 0;
      const at = Math.min(run, sg.len - 0.04);
      return { i, at, rate, hold: !lineClock.running || u.rate <= 0 || run >= sg.len - 0.04, target: mod(sg.a + at, p.D) };
    };
    const drive = (g: ReturnType<typeof aim>, D: number) => {
      if (v.seeking) return;
      const d = lag(g.target, v.currentTime, D);
      if (g.hold) {
        if (!v.paused) v.pause();
        if (Math.abs(d) > 0.06) v.currentTime = g.target;
        return;
      }
      if (Math.abs(d) > 0.5) v.currentTime = g.target;
      else v.playbackRate = clamp(g.rate * (1 + clamp(d, -0.35, 0.35)), 0.25, 4);
      if (v.paused) v.play().catch(() => {});
    };

    const mirror = (b: Box): Box => (flip ? { ...b, x: 1 - b.x - b.w } : b);
    const spotOf = (o: ClipObject | null, b: Box, unit: number): Box => {
      const sp = o?.spot ?? [0.1 + unitRand(def.id, unit, 6) * 0.5, 0.12 + unitRand(def.id, unit, 7) * 0.5, 0.3, 0.3];
      return { x: b.x + sp[0] * b.w, y: b.y + sp[1] * b.h, w: sp[2] * b.w, h: sp[3] * b.h };
    };
    /** The tracked parts in the frame at clip time `t`. `i` is the stretch the line is on, part `n`. */
    const partsAt = (p: Plan, t: number, i: number, n: number): Seen[] => {
      const cur = p.segOf(t);
      const out: Seen[] = [];
      for (const o of p.objects) {
        const b = boxAt(o, t);
        if (!b) continue;
        let d = (o.wide ? cur : o.seg) - i;
        if (d > p.c / 2) d -= p.c;
        else if (d < -p.c / 2) d += p.c;
        out.push({ box: mirror(b), spot: mirror(spotOf(o, b, n + d)), unit: n + d, id: n + d + o.ord * 100003 });
      }
      return out;
    };
    // no track for this picture (this device's camera): follow where the picture moves instead
    let loose: Box = { x: 0.33, y: 0.3, w: 0.34, h: 0.4 };
    const looseAt = (unit: number): Seen => {
      const sub = opts.current.source === 'line' ? clip?.meta?.subject : undefined;
      let target = sub ? { ...sub } : { x: 0.33, y: 0.31, w: 0.34, h: 0.42 };
      let sw = 0;
      let cx = 0;
      let cy = 0;
      for (let k = 0; k < N; k++) {
        const w = err[k] * err[k];
        sw += w;
        cx += w * ((k % GW) + 0.5);
        cy += w * (Math.floor(k / GW) + 0.5);
      }
      if (sw > 1) {
        const lean = sub ? 0.22 : 0.8;
        target = { ...target, x: target.x + (cx / sw / GW - target.w / 2 - target.x) * lean, y: target.y + (cy / sw / GH - target.h / 2 - target.y) * lean };
      }
      loose = { x: loose.x + (target.x - loose.x) * 0.1, y: loose.y + (target.y - loose.y) * 0.1, w: loose.w + (target.w - loose.w) * 0.1, h: loose.h + (target.h - loose.h) * 0.1 };
      const box = mirror({ ...loose, x: clamp(loose.x, 0.02, 0.98 - loose.w), y: clamp(loose.y, 0.12, 0.9 - loose.h) });
      return { box, spot: spotOf(null, box, unit), unit, id: unit };
    };

    // -- drawing, in the picture's own 960 x 540; `px` is how many of those make one screen pixel
    let px = 2;
    const drawPart = (part: Seen, j: Verdict) => {
      const bx = part.box.x * W;
      const by = part.box.y * H;
      const bw = part.box.w * W;
      const bh = part.box.h * H;
      const c = j.ok ? '#ffffff' : RED;
      const L = clamp(Math.min(bw, bh) * 0.24, 6 * px, 20 * px);
      ctx.strokeStyle = c;
      ctx.lineWidth = (j.ok ? 1.5 : 2.25) * px;
      ctx.beginPath();
      for (const [cx, cy, dx, dy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]] as const) {
        ctx.moveTo(cx + dx * L, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * L);
      }
      ctx.stroke();
      if (!j.ok) {
        // the flaw itself
        const s = part.spot;
        ctx.lineWidth = 1.5 * px;
        ctx.strokeRect(s.x * W, s.y * H, s.w * W, s.h * H);
        ctx.fillStyle = 'rgba(226,38,28,0.16)';
        ctx.fillRect(s.x * W, s.y * H, s.w * W, s.h * H);
      }
      if (px > 4.8) return; // too small on screen to letter
      const text = `${j.label}  ${j.score.toFixed(2)}`;
      const fs = 10.5 * px;
      ctx.font = `600 ${fs}px 'IBM Plex Mono', ui-monospace, monospace`;
      const tw = ctx.measureText(text).width + 10 * px;
      const th = 15 * px;
      const tx = clamp(bx, 4 * px, W - tw - 4 * px);
      // above the part; under it when the top of the picture is in the way
      let ty = by - th - 3 * px;
      if (ty < (compact ? 4 : 30) * px) ty = by + bh + 3 * px + th < H - 34 * px ? by + bh + 3 * px : by + 3 * px;
      ctx.fillStyle = j.ok ? 'rgba(12,14,16,0.74)' : RED;
      ctx.fillRect(tx, ty, tw, th);
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, tx + 5 * px, ty + th / 2 + 0.5 * px);
    };

    const drawHeat = (now: number, gain: number, hot: Seen[]) => {
      const cw = W / GW;
      const ch = H / GH;
      const scale = Math.max(6, mean * 3.2);
      for (let k = 0; k < N; k++) {
        const gx = flip ? GW - 1 - (k % GW) : k % GW;
        const gy = Math.floor(k / GW);
        // on a flagged part the error gathers on the flaw
        let near = 0;
        for (const part of hot) {
          const sx = (part.spot.x + part.spot.w / 2) * GW;
          const sy = (part.spot.y + part.spot.h / 2) * GH;
          const sig = Math.max(1.3, part.spot.w * GW * 0.75);
          near = Math.max(near, Math.exp(-((gx + 0.5 - sx) ** 2 + (gy + 0.5 - sy) ** 2) / (2 * sig * sig)));
        }
        const live = (err[k] / scale) * gain;
        const val = live * (1 - near * 0.6) + near * (1.2 + live * 0.5 + Math.sin(now / 240 + k * 1.7) * 0.2);
        const floor = near > 0.2 ? 0.5 : 0.85;
        if (val < floor) continue;
        const a = Math.min(1, val - floor);
        ctx.fillStyle = near > 0.2 ? `rgba(226,38,28,${0.14 + a * 0.36})` : `rgba(255,255,255,${0.05 + a * 0.15})`;
        ctx.fillRect(gx * cw + 1, gy * ch + 1, cw - 2, ch - 2);
      }
    };

    // -- image model: one still per part
    let shotUnit: number | null = null;
    let still: Seen[] = [];
    let flashAt = -1e9;
    const thumb = document.createElement('canvas');
    thumb.width = 192;
    thumb.height = 108;
    const thctx = thumb.getContext('2d')!;
    const takeStill = (now: number, unit: number, parts: Seen[]) => {
      const sc = stillRef.current;
      const s2 = sc?.getContext('2d');
      if (!sc || !s2) return;
      s2.save();
      if (flip) {
        s2.translate(W, 0);
        s2.scale(-1, 1);
      }
      s2.drawImage(v, 0, 0, W, H);
      s2.restore();
      // the still is of one part: the one this stretch of the clip belongs to, else the biggest in view
      const main = parts.find((x) => x.unit === unit) ?? parts.slice().sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)[0] ?? looseAt(unit);
      still = [{ ...main, unit, id: unit }];
      shotUnit = unit;
      flashAt = now;
      if (compact) return;
      // the gallery keeps the part itself, with a little room round it
      const b = main.box;
      const cw = clamp(Math.max(b.w * 1.5, b.h * 1.5), 0.3, 1);
      const cx = clamp(b.x + b.w / 2 - cw / 2, 0, 1 - cw);
      const cy = clamp(b.y + b.h / 2 - cw / 2, 0, 1 - cw);
      thctx.drawImage(sc, cx * W, cy * H, cw * W, cw * H, 0, 0, thumb.width, thumb.height);
      const j = judge(unit);
      const url = thumb.toDataURL('image/jpeg', 0.7);
      setShots((x) => [{ n: unit, url, ...j }, ...x.filter((y) => y.n !== unit)].slice(0, 6));
    };
    const drawInset = () => {
      const sc = stillRef.current;
      const main = still[0];
      if (!sc || !main) return;
      const b = main.box;
      const side = clamp(Math.max(b.w * W, b.h * H) * 1.2, 90, H);
      const sx = clamp((b.x + b.w / 2) * W - side / 2, 0, W - side);
      const sy = clamp((b.y + b.h / 2) * H - side / 2, 0, H - side);
      const S = 92 * px;
      // on the side of the picture the part is not on
      const dx = b.x + b.w / 2 > 0.5 ? 12 * px : W - S - 12 * px;
      const dy = (H - S) / 2 - 4 * px;
      ctx.drawImage(sc, sx, sy, side, side, dx, dy, S, S);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1 * px;
      ctx.strokeRect(dx, dy, S, S);
      ctx.fillStyle = 'rgba(12,14,16,0.78)';
      ctx.fillRect(dx - 0.5 * px, dy + S, S + px, 14 * px);
      ctx.fillStyle = '#fff';
      ctx.font = `${8.5 * px}px 'IBM Plex Mono', ui-monospace, monospace`;
      ctx.textBaseline = 'middle';
      ctx.fillText('model input 384²', dx + 4 * px, dy + S + 7.5 * px);
    };

    let raf = 0;
    let lastGrid = 0;
    let lastSync = 0;
    let lastMeasure = -1e9;
    let lastUnit: number | null = null;
    let unitTick = false;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!seen) return;
      const s = useSim.getState();
      const r = s.st[def.id];
      const line = opts.current.source === 'line';
      const u = unitAt(def.id);
      const p = line ? getPlan() : null;
      const ready = v.readyState >= 2 && v.videoWidth > 0;
      if (now - lastMeasure > 500) {
        lastMeasure = now;
        px = W / Math.max(60, canvas.clientWidth);
      }

      // keep the clip in step with the line
      const g = p && v.readyState >= 1 ? aim(p, u) : null;
      if (g && now - lastSync > 110) {
        lastSync = now;
        drive(g, p!.D);
      }
      const mt = frameT ?? v.currentTime;

      if (u.n !== lastUnit) {
        if (lastUnit != null) unitTick = true;
        lastUnit = u.n;
        if (unitRef.current) unitRef.current.textContent = `part ${u.n}`;
      }
      if (clockRef.current) clockRef.current.textContent = fmtClock(s.clock0 + s.t * 1000 + (now % 500), true);
      if (confRef.current) confRef.current.textContent = r.conf.toFixed(3);

      // the pixels against what the last frames predicted
      const heat = !image && opts.current.marks && px < 4.4;
      const gridDue = now - lastGrid > 80;
      if (gridDue && ready && (heat || !p || !compact)) {
        lastGrid = now;
        try {
          sctx.drawImage(v, 0, 0, GW, GH);
          const data = sctx.getImageData(0, 0, GW, GH).data;
          let sum = 0;
          for (let k = 0; k < N; k++) {
            const lum = data[k * 4] * 0.299 + data[k * 4 + 1] * 0.587 + data[k * 4 + 2] * 0.114;
            if (!primed) expect[k] = lum;
            const d = Math.abs(lum - expect[k]);
            expect[k] = expect[k] * 0.86 + lum * 0.14;
            err[k] = err[k] * 0.62 + d * 0.38;
            sum += err[k];
          }
          primed = true;
          mean = sum / N;
        } catch {
          /* frame not readable yet */
        }
      }
      const gain = 1 + Math.max(0, def.baseline - r.conf) * 9;

      // the parts in the picture
      const tracked = p && p.objects.length > 0;
      let parts: Seen[] = [];
      if (image) {
        if (ready && !v.seeking) {
          const here = () => (tracked ? partsAt(p!, mt, g?.i ?? p!.segOf(mt), u.n) : []);
          if (shotUnit == null) {
            // straight away, so there is a picture: the part that has passed its place in front of the camera
            takeStill(now, g && g.at < p!.shot[g.i] - 0.05 ? u.n - 1 : u.n, here());
          } else if (u.n !== shotUnit && (!g || (g.at >= p!.shot[g.i] - 0.05 && Math.abs(lag(g.target, mt, p!.D)) < 0.3))) {
            takeStill(now, u.n, here());
          }
        }
        parts = still;
      } else if (tracked) parts = partsAt(p!, mt, g?.i ?? p!.segOf(mt), u.n);
      else if (ready) parts = [looseAt(u.n)];

      ctx.clearRect(0, 0, W, H);
      if (opts.current.marks) {
        const judged = parts.map((part) => ({ part, j: judge(part.id) }));
        if (heat) drawHeat(now, gain, judged.filter((x) => !x.j.ok).map((x) => x.part));
        for (const x of judged) drawPart(x.part, x.j);
      }
      if (image) {
        if (!compact) {
          if (opts.current.marks) drawInset();
          // how long until the next part
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.fillRect(0, H - 2.5 * px, W * u.f, 2.5 * px);
        }
        const fl = 1 - (now - flashAt) / 170;
        if (fl > 0) {
          ctx.fillStyle = `rgba(255,255,255,${(fl * 0.5).toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
        }
        return;
      }

      // error trace under the picture, with a tick each time the next part arrives
      const tc = traceRef.current;
      if (!gridDue || !tc || !tctx) return;
      trace.push({ e: Math.min(1, (mean / 14) * gain), tick: unitTick });
      unitTick = false;
      if (trace.length > TRACE) trace.shift();
      const tw = tc.width;
      const th = tc.height;
      tctx.clearRect(0, 0, tw, th);
      const bwid = tw / TRACE;
      for (let k = 0; k < trace.length; k++) {
        const x = (TRACE - trace.length + k) * bwid;
        if (trace[k].tick) {
          tctx.fillStyle = ruleC;
          tctx.fillRect(x, 0, 1, th);
        }
        const hgt = Math.max(1.5, trace[k].e * (th - 2));
        tctx.fillStyle = trace[k].e > 0.55 ? redC : inkC;
        tctx.fillRect(x, th - hgt, Math.max(1, bwid - 1.5), hgt);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      v.removeEventListener('seeked', reprime);
      io.disconnect();
      if (vfc) v.cancelVideoFrameCallback(vfc);
    };
  }, [def, feed, clip, flip, theme, image, compact]);

  // a new station or method starts its gallery again
  useEffect(() => setShots([]), [stationId, mode]);

  if (compact) {
    return (
      <div className={`feed-pic compact ${image ? 'img' : ''}`}>
        <video ref={videoRef} muted loop playsInline className={flip ? 'flip' : ''} />
        {image && <canvas ref={stillRef} className="still" width={W} height={H} />}
        <canvas ref={overlayRef} width={W} height={H} />
        <div className="feed-hud h-tl mono">
          <b>{camId(def)}</b>
          {!image && <i className="rec" />}
        </div>
        {problem && <div className="feed-msg">{problem}</div>}
      </div>
    );
  }

  return (
    <div className="feed">
      <div className={`feed-pic ${image ? 'img' : ''}`} ref={wrapRef}>
        <video ref={videoRef} muted loop playsInline className={flip ? 'flip' : ''} />
        {image && <canvas ref={stillRef} className="still" width={W} height={H} />}
        <canvas ref={overlayRef} width={W} height={H} />
        <div className="feed-hud h-tl mono">
          <b>{camId(def)}</b>
          <span>{source === 'device' ? 'device camera' : def.code} · <span ref={unitRef} /></span>
        </div>
        <div className="feed-hud h-tr mono">
          {image ? <span>one still per part</span> : <><i className="rec" /><span ref={clockRef} /></>}
        </div>
        <div className="feed-hud h-bl mono">
          <span>conf</span>
          <b ref={confRef} />
        </div>
        {problem && <div className="feed-msg">{problem}</div>}
        <div className="feed-tools">
          <button className={marks ? 'on' : ''} onClick={() => setMarks((x) => !x)} title="Show what the model marks in the picture">Overlay</button>
          <button className={source === 'device' ? 'on' : ''} onClick={() => setSource((x) => (x === 'line' ? 'device' : 'line'))} title="Point this device's camera at a part and run the same overlay on it">
            {source === 'device' ? 'Back to line' : 'Use my camera'}
          </button>
          {onTwin && <button className="t3d" onClick={onTwin} title="The station as a 3D model"><Icon name="cube" size={14} /><span>3D model</span></button>}
          <button onClick={() => wrapRef.current?.requestFullscreen?.()} title="Fullscreen"><Icon name="expand" size={13} /></button>
        </div>
      </div>
      {image ? (
        <div className="feed-shots">
          <span className="ff-l">Last parts<small className="mono">one still each · judged one at a time</small></span>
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
          <span className="ff-l">Prediction error<small className="mono">line = new part</small></span>
          <canvas ref={traceRef} width={TRACE * 4} height={26} />
        </div>
      )}
    </div>
  );
}

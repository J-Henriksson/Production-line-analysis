// The line camera (or this device's camera) with the model's reading drawn on top.
//
// The clip is its own clock. It plays at the speed it was filmed at, start to end and round again,
// and is never sped up, slowed or moved to keep time with the line: a steady clip is a smooth one.
// The parts are counted as they pass in the picture, one for each stretch of footage the clip
// comes to. Only footage kept for flagged parts has to be cut to, and that cut is made on a second
// player that already stands on the frame, so the picture does not wait for it.
//
// The classification window is drawn where the part is in that frame: public/feeds/tracks.json
// says where, clip by clip. So the window sits on the part and nowhere else, and a flagged part
// gets a second, smaller window on the flaw itself. A part that comes into view or leaves it has
// its window fade in or out, and a window that would go and come back in the same place within a
// moment (a nest between two parts) stays where it is.
//
//   video  the live clip, the motion the model did not expect (computed from the pixels), and a trace of that error
//   image  one still per part, taken as it passes; the verdict belongs to the still, not to the clip.
//          No two parts arrive alike, so no two stills are alike: each is its own frame of the clip,
//          with the part a little moved, turned, nearer or further, under its own light. A new still
//          pushes the last one out, the model reads it, and only then does it have a verdict.

import { useEffect, useRef, useState } from 'react';
import { STATION_BY_ID } from '../data/plant';
import { FEEDS, feedManifest, feedTracks, feedUrl, type ClipObject, type ClipTrack, type FeedMeta } from '../data/feeds';
import { TICK, camId, fmtClock, topDefect, useSim } from '../sim/store';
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
/** Clip seconds a window takes to fade in or out as its part comes into view or leaves it. */
const FADE = 0.22;
/** The longest a window may be gone and come back in the same place and still be drawn as one that stayed. */
const BRIDGE = 0.8;
/** Clip seconds into a stretch at which the second player is stood on the next one, and before its end at which the cut to it begins. */
const CUE = 0.25;
const XFADE = 0.2;
/** Image model: how far into its cycle a part is when its still is taken. */
const DUE = 0.1;
/** Milliseconds a new still takes to push the last one out, and then the model takes to read it. */
const SLIDE = 300;
const THINK = 480;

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
  /** How much of the window is there, 0 to 1: less as its part comes into view or leaves it. */
  a: number;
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
  /** Seconds into each stretch at which its part is best in view. */
  shot: number[];
  /** Every moment of each stretch at which its part is whole in the picture and near enough: any of them makes a still. */
  good: number[][];
  /** The clip times at which each stretch begins in the footage. */
  units: number[];
  /**
   * `seg`: the stretch a part came in on. `ord`: its place among those in view with it from the same one.
   * `wide`: in view all clip long, so it is whichever part the line is on. `fadeIn`, `fadeOut`: whether its
   * window fades at that end. `bridge`: not a part, but the window held between one part and the next in the same place.
   */
  objects: (ClipObject & { seg: number; ord: number; wide: boolean; fadeIn: boolean; fadeOut: boolean; bridge: boolean })[];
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
    objects.push({ ...o, seg, wide, ord, fadeIn: true, fadeOut: true, bridge: false });
  }
  // A window whose track runs to the start or end of the clip, or to where a stretch begins, is
  // simply there: the picture itself changes at that moment. Anywhere else it fades. And where a
  // window ends and another begins in the same place a moment later, it is held in between.
  const hard = (t: number) => t < 0.06 || t > D - 0.06 || units.some((x) => Math.abs(x - t) < 0.06);
  for (const o of objects.slice()) {
    const first = o.keys[0];
    const last = o.keys[o.keys.length - 1];
    if (hard(first[0])) o.fadeIn = false;
    if (hard(last[0])) o.fadeOut = false;
    if (o.wide) continue;
    const next = objects
      .filter((x) => x !== o && !x.wide && !x.bridge && x.keys[0][0] > last[0] + 0.02 && x.keys[0][0] - last[0] <= BRIDGE)
      .sort((a, b) => a.keys[0][0] - b.keys[0][0])[0];
    if (!next) continue;
    const b = next.keys[0];
    const same = Math.abs(last[1] + last[3] / 2 - b[1] - b[3] / 2) < 0.04 && Math.abs(last[2] + last[4] / 2 - b[2] - b[4] / 2) < 0.04 && Math.abs(last[3] - b[3]) < 0.06 && Math.abs(last[4] - b[4]) < 0.06;
    if (!same) continue;
    o.fadeOut = false;
    next.fadeIn = false;
    objects.push({ keys: [last, b], spot: o.spot, seg: o.seg, ord: o.ord, wide: false, fadeIn: false, fadeOut: false, bridge: true });
  }
  const marked = (track?.flaw ?? []).filter((i) => i >= 0 && i < c);
  const clean = marked.length ? segs.map((_, i) => i).filter((i) => !marked.includes(i)) : [];
  const shot = segs.map((sg, i) => {
    let best = -1;
    let at = sg.len * 0.5;
    for (const o of objects) {
      if (o.bridge) continue;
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
  const good = segs.map((sg, i) => {
    const whole: { p: number; area: number }[] = [];
    for (let p = 0.05; p < sg.len - 0.05; p += 0.1) {
      const t = mod(sg.a + p, D);
      let area = 0;
      for (const o of objects) {
        if (o.bridge || (o.wide ? segOf(t) : o.seg) !== i) continue;
        const b = boxAt(o, t);
        if (b && b.x > 0.02 && b.y > 0.02 && b.x + b.w < 0.98 && b.y + b.h < 0.98) area = Math.max(area, b.w * b.h);
      }
      if (area) whole.push({ p, area });
    }
    const most = Math.max(0, ...whole.map((x) => x.area));
    return whole.filter((x) => x.area >= most * 0.6).map((x) => x.p);
  });
  return { D, c, start, units, segs, shot, good, objects, segOf, clean, marked: clean.length ? marked : [] };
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

// ---------------------------------------------------------------------------
// One still per part, and no two parts arrive alike
// ---------------------------------------------------------------------------

/** How one part sits under the camera: moved, turned and nearer or further than the last, under its own light. */
interface Pose {
  /** The point the picture is turned and scaled about, and how far that point is moved, in picture pixels. */
  ax: number;
  ay: number;
  tx: number;
  ty: number;
  rot: number;
  s: number;
  /** Exposure, contrast and colour of this exposure. */
  filter: string;
  /** Which way the light falls across the picture, and how strongly. */
  lit: number;
  shade: number;
}
/** The frame as the clip has it. */
const LEVEL: Pose = { ax: W / 2, ay: H / 2, tx: 0, ty: 0, rot: 0, s: 1, filter: 'none', lit: 0, shade: 0 };

/** The least scale at which the turned and moved picture still fills the frame. */
function cover(ax: number, ay: number, tx: number, ty: number, rot: number) {
  const c = Math.cos(rot);
  const sn = Math.sin(rot);
  let s = 1;
  for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    // the corner of the frame, back through the move and the turn
    const dx = cx - ax - tx;
    const dy = cy - ay - ty;
    const qx = dx * c + dy * sn;
    const qy = dy * c - dx * sn;
    s = Math.max(s, qx > 0 ? qx / (W - ax) : -qx / ax, qy > 0 ? qy / (H - ay) : -qy / ay);
  }
  return s * 1.004;
}

/** Where a box in the clip's frame lands in the still. */
function place(p: Pose, b: Box): Box {
  const c = Math.cos(p.rot);
  const sn = Math.sin(p.rot);
  const dx = (b.x + b.w / 2) * W - p.ax;
  const dy = (b.y + b.h / 2) * H - p.ay;
  const w = b.w * p.s;
  const h = b.h * p.s;
  return { x: (p.ax + p.tx + p.s * (dx * c - dy * sn)) / W - w / 2, y: (p.ay + p.ty + p.s * (dx * sn + dy * c)) / H - h / 2, w, h };
}

/** The pose of a station's nth part: the same every time it is asked, and one that keeps the part whole in the picture. */
function poseOf(id: string, n: number, box: Box): Pose {
  const r = (ch: number) => unitRand(id, n, 21 + ch) * 2 - 1;
  const ax = clamp((box.x + box.w / 2) * W, W * 0.2, W * 0.8);
  const ay = clamp((box.y + box.h / 2) * H, H * 0.2, H * 0.8);
  const filter = `brightness(${(1 + r(4) * 0.12).toFixed(3)}) contrast(${(1.02 + r(5) * 0.08).toFixed(3)}) saturate(${(1 + r(6) * 0.18).toFixed(3)})`;
  const light = { lit: r(7) * Math.PI, shade: 0.1 + Math.abs(r(8)) * 0.14 };
  // as much of the move as the frame has room for
  for (let k = 1; k > 0.1; k *= 0.6) {
    const rot = r(0) * 0.065 * k;
    const tx = r(1) * 0.07 * W * k;
    const ty = r(2) * 0.08 * H * k;
    const s = Math.max(1 + (0.08 + r(3) * 0.08) * k, cover(ax, ay, tx, ty, rot));
    const pose = { ax, ay, tx, ty, rot, s, filter, ...light };
    const b = place(pose, box);
    if (s <= 1.4 && b.x > 0.012 && b.y > 0.03 && b.x + b.w < 0.988 && b.y + b.h < 0.97) return pose;
  }
  return { ...LEVEL, filter, ...light };
}

/** The window the detector puts on a part: on it, and never quite the same twice. */
function windowOf(id: string, n: number, b: Box): Box {
  const r = (ch: number) => unitRand(id, n, 31 + ch) * 2 - 1;
  const k = 1.03 + r(0) * 0.045;
  const w = Math.min(b.w * k, 0.99);
  const h = Math.min(b.h * k, 0.99);
  return { x: clamp(b.x + b.w / 2 - w / 2 + r(1) * 0.035 * b.w, 0.004, 0.996 - w), y: clamp(b.y + b.h / 2 - h / 2 + r(2) * 0.035 * b.h, 0.004, 0.996 - h), w, h };
}

export function CameraFeed({ stationId, compact = false, mode = 'video', onTwin }: { stationId: string; compact?: boolean; mode?: FeedMode; onTwin?: () => void }) {
  const def = STATION_BY_ID[stationId];
  const feed = FEEDS[stationId];
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const spareRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const traceRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const confRef = useRef<HTMLElement>(null);
  const unitRef = useRef<HTMLSpanElement>(null);
  const stillRef = useRef<HTMLCanvasElement>(null);
  const shotRef = useRef<HTMLSpanElement>(null);
  const rowRef = useRef<HTMLOListElement>(null);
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
    // a tile on the camera wall plays the half-size copy: a hall of them decodes a quarter of the pixels
    v.src = feedUrl(feed.key, 'mp4', compact);
    v.poster = feedUrl(feed.key, 'jpg');
    const fail = () => setProblem('No picture from this camera.');
    v.addEventListener('error', fail, { once: true });
    return () => {
      v.removeEventListener('error', fail);
      // both players let go of the clip
      for (const el of [v, spareRef.current]) {
        if (!el) continue;
        el.removeAttribute('src');
        el.load();
      }
    };
  }, [source, feed, compact]);

  // the line, the pixels and the overlay
  useEffect(() => {
    // `v` is the player in the picture and `w` the one waiting behind it; a cut changes them over
    let v = videoRef.current!;
    let w = spareRef.current!;
    w.classList.add('off');
    w.pause();
    const players = [v, w];
    const canvas = overlayRef.current!;
    const ctx = canvas.getContext('2d')!;
    // everything is drawn in the picture's own 960 x 540, whatever size the canvas is (a tile's is half that)
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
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
    // what this camera's picture usually does: a busy clip is not an alarming one, so the trace shows the error against this
    let usual = 0;
    let sampled = 0;

    let plan: Plan | null = null;
    const getPlan = () => {
      if (plan || !clip) return plan;
      const D = clip.meta?.duration ?? (Number.isFinite(v.duration) ? v.duration : 0);
      if (D > 0) plan = planClip(clip.track, D, feed?.offset ?? 0);
      return plan;
    };

    // the frame that is on screen, not the one being decoded, and when it was put there
    let frameT: number | null = null;
    let frameAt = -1e9;
    let fresh = true; // the marks have to be drawn again whatever the frame (the canvas was resized)
    let lastPaint = -1e9;
    let paintedT = -1;
    const vfc = new Map<HTMLVideoElement, number>();
    if ('requestVideoFrameCallback' in v) {
      for (const el of players) {
        const onFrame: VideoFrameRequestCallback = (at, md) => {
          if (el === v) {
            frameT = md.mediaTime;
            frameAt = at;
          }
          vfc.set(el, el.requestVideoFrameCallback(onFrame));
        };
        vfc.set(el, el.requestVideoFrameCallback(onFrame));
      }
    }

    // a cut in the footage (the loop coming round, a jump to the next part) is not something the model failed to predict
    const reprime = () => (primed = false);
    for (const el of players) el.addEventListener('seeked', reprime);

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

    /** The stretch of the clip that is part `n`. */
    const stretch = (p: Plan, n: number) => {
      // footage that shows a marked defect is kept for the parts the station flags
      const pool = p.marked.length ? (judge(n).ok ? p.clean : p.marked) : null;
      return pool ? pool[mod(n + p.start, pool.length)] : mod(n + p.start, p.c);
    };
    // -- video model: the clip is its own clock
    /** The part in the picture and the stretch of the clip it is on. */
    let part: { n: number; i: number } | null = null;
    let phase = 0; // clip seconds into that stretch at the last look
    let cued = -1; // the clip time the second player stands ready on
    let cutAt = -1e9; // when the picture last changed over, so the marks come in with it
    /** Stand the second player on a frame, ready to take over from it. */
    const cue = (t: number) => {
      if (cued === t) return;
      if (!w.currentSrc && !w.getAttribute('src')) w.src = v.currentSrc || v.src;
      cued = t;
      w.pause();
      w.currentTime = t;
    };
    /** Go to another stretch: the second player takes over as the two pictures cross, and the first stops under it. */
    const cut = (t: number, now: number) => {
      const ready = cued === t && !w.seeking && w.readyState >= 2;
      cued = -1;
      if (!ready) {
        v.currentTime = t; // nothing standing ready: cut the picture itself
        return;
      }
      const old = v;
      [v, w] = [w, v];
      if (v.playbackRate !== 1) v.playbackRate = 1;
      v.play().catch(() => {});
      // the spare lies on top: it comes in over the first player, or goes out to show it
      spareRef.current?.classList.toggle('off', v !== spareRef.current);
      setTimeout(() => old !== v && old.pause(), XFADE * 1000 + 60);
      frameT = null;
      primed = false;
      cutAt = now;
    };
    const run = (p: Plan, u: Unit, now: number) => {
      if (v.seeking) return;
      if (!part) {
        // Each station starts its clip at its own place, so two that share a clip are out of step.
        // A picture that is already running (the marks were only set up again) carries on from where it is.
        const going = !v.paused && v.currentTime > 0.1;
        const i = p.marked.length ? stretch(p, u.n) : -1;
        // (where a part's footage is picked for its verdict, that is a different moment of the same stretch)
        const off = feed?.offset ?? 0;
        const t = going ? v.currentTime : Math.min(i >= 0 ? p.segs[i].a + mod(off, Math.max(0.1, p.segs[i].len - 0.6)) : mod(off, p.D), p.D - 0.2);
        part = { n: u.n, i: p.segOf(t + 0.02) };
        phase = mod(t - p.units[part.i], p.D);
        if (!going && Math.abs(v.currentTime - t) > 0.05) {
          v.currentTime = t;
          return;
        }
      }
      if (!lineClock.running) {
        // production is stopped: so is the picture
        if (!v.paused) v.pause();
        return;
      }
      if (v.playbackRate !== 1) v.playbackRate = 1;
      if (v.paused) v.play().catch(() => {});
      const t = v.currentTime;
      const seg = p.segOf(t);
      if (!p.marked.length) {
        // the next part: the clip has come to its next stretch, or round to the start of its only one
        const at = mod(t - p.units[seg], p.D);
        if (seg !== part.i || at < phase - p.D / 2) part = { n: part.n + 1, i: seg };
        phase = at;
        return;
      }
      // Footage with a marked defect is for the parts the station flags, clean footage for the rest.
      const sg = p.segs[part.i];
      let at = mod(t - sg.a, p.D);
      if (at > p.D - 0.5) at = 0; // a frame short of the stretch's own start
      const nn = part.n + 1;
      const ni = stretch(p, nn);
      if (ni === (part.i + 1) % p.c) {
        // the next part's footage follows this one's in the clip: let it run on
        if (seg === ni) part = { n: nn, i: ni };
        return;
      }
      const to = p.segs[ni].a;
      if (at > CUE) cue(to);
      if (at >= sg.len - XFADE) {
        cut(to, now);
        part = { n: nn, i: ni };
      }
    };
    /** The frame part `n` has its still taken from: any moment of its stretch at which it is whole in the picture. */
    const frameOf = (p: Plan, n: number) => {
      const i = stretch(p, n);
      const ok = p.good[i];
      const at = ok.length ? ok[Math.floor(unitRand(def.id, n, 20) * ok.length)] : p.shot[i];
      return { n, i, t: Math.min(mod(p.segs[i].a + at, p.D), p.D - 0.05) };
    };
    /** Stand the clip on one frame. */
    const stand = (t: number, D: number) => {
      if (!v.paused) v.pause();
      if (!v.seeking && Math.abs(lag(t, v.currentTime, D)) > 0.03) v.currentTime = t;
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
        // in and out over a moment, as the part comes into view or leaves it
        let a = 1;
        if (o.fadeIn) a = Math.min(a, (t - o.keys[0][0]) / FADE);
        if (o.fadeOut) a = Math.min(a, (o.keys[o.keys.length - 1][0] - t) / FADE);
        a = clamp(a, 0, 1);
        if (a < 0.02) continue;
        out.push({ box: mirror(b), spot: mirror(spotOf(o, b, n + d)), unit: n + d, id: n + d + o.ord * 100003, a: a * a * (3 - 2 * a) });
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
      return { box, spot: spotOf(null, box, unit), unit, id: unit, a: 1 };
    };

    // -- drawing, in the picture's own 960 x 540; `px` is how many of those make one screen pixel
    let px = 2;
    const corners = (b: Box, color: string, weight: number) => {
      const bx = b.x * W;
      const by = b.y * H;
      const bw = b.w * W;
      const bh = b.h * H;
      const L = clamp(Math.min(bw, bh) * 0.24, 6 * px, 20 * px);
      ctx.strokeStyle = color;
      ctx.lineWidth = weight * px;
      ctx.beginPath();
      for (const [cx, cy, dx, dy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]] as const) {
        ctx.moveTo(cx + dx * L, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * L);
      }
      ctx.stroke();
    };
    /** The read running down a box: a line with a little light behind it. `f` is how far down, 0 to 1. */
    const sweep = (x: number, y: number, w: number, h: number, f: number) => {
      const at = y + h * clamp(f, 0, 1);
      const tail = Math.min(h * 0.4, at - y);
      if (tail > 0) {
        const gr = ctx.createLinearGradient(0, at - tail, 0, at);
        gr.addColorStop(0, 'rgba(255,255,255,0)');
        gr.addColorStop(1, 'rgba(255,255,255,0.3)');
        ctx.fillStyle = gr;
        ctx.fillRect(x, at - tail, w, tail);
      }
      ctx.fillStyle = '#fff';
      ctx.fillRect(x, at - 0.75 * px, w, 1.5 * px);
    };
    const drawPart = (part: Seen, j: Verdict, fade = 1) => {
      ctx.globalAlpha = part.a * fade;
      corners(part.box, j.ok ? '#ffffff' : RED, j.ok ? 1.5 : 2.25);
      if (!j.ok) {
        // the flaw itself
        const s = part.spot;
        ctx.lineWidth = 1.5 * px;
        ctx.strokeRect(s.x * W, s.y * H, s.w * W, s.h * H);
        ctx.fillStyle = 'rgba(226,38,28,0.16)';
        ctx.fillRect(s.x * W, s.y * H, s.w * W, s.h * H);
      }
      tag(part.box, `${j.label}  ${j.score.toFixed(2)}`, j.ok ? 'rgba(12,14,16,0.74)' : RED);
      ctx.globalAlpha = 1;
    };
    /** A still the model has not answered for yet: the window is on the part and the read runs down it. */
    const drawReading = (part: Seen, f: number) => {
      const b = part.box;
      corners(b, '#ffffff', 1.5);
      sweep(b.x * W, b.y * H, b.w * W, b.h * H, f);
      tag(b, 'classifying', 'rgba(12,14,16,0.74)');
    };
    const tag = (b: Box, text: string, ground: string) => {
      if (px > 4.8) return; // too small on screen to letter
      const bx = b.x * W;
      const by = b.y * H;
      const bh = b.h * H;
      const fs = 10.5 * px;
      ctx.font = `600 ${fs}px 'IBM Plex Mono', ui-monospace, monospace`;
      const tw = ctx.measureText(text).width + 10 * px;
      const th = 15 * px;
      const tx = clamp(bx, 4 * px, W - tw - 4 * px);
      // above the part; under it when the top of the picture is in the way
      let ty = by - th - 3 * px;
      if (ty < (compact ? 4 : 30) * px) ty = by + bh + 3 * px + th < H - 34 * px ? by + bh + 3 * px : by + 3 * px;
      ctx.fillStyle = ground;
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
    let shotAt = -1e9;
    let still: Seen[] = [];
    let flashAt = -1e9;
    let want: { n: number; i: number; t: number } | null = null;
    // A station's sheet keeps this still and the one before it, so the new one can push the old one
    // out. A tile on the camera wall draws straight into its picture.
    const strip = image && !compact;
    const blank = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      return c;
    };
    let cur = strip ? blank() : null;
    let old = strip ? blank() : null;
    let slid = false; // this still pushed another out
    let settled = false; // and has come to rest in the picture
    let slideMs = SLIDE;
    let thinkMs = THINK;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const thumb = document.createElement('canvas');
    thumb.width = 192;
    thumb.height = 108;
    const thctx = thumb.getContext('2d')!;
    // the row of last parts gets a part once its verdict is in
    let pending: Shot | null = null;
    const file = () => {
      if (!pending) return;
      const shot = pending;
      pending = null;
      setShots((x) => [shot, ...x.filter((y) => y.n !== shot.n)].slice(0, 6));
    };
    const takeStill = (now: number, unit: number, parts: Seen[]) => {
      const target = strip ? old : stillRef.current;
      const s2 = target?.getContext('2d');
      if (!target || !s2) return;
      file(); // the last part is answered for before the next picture is taken
      // the still is of one part: the one this stretch of the clip belongs to, else the biggest in view
      const main = parts.find((x) => x.unit === unit) ?? parts.slice().sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)[0] ?? looseAt(unit);
      // this device's camera is pointed at something new each time as it is
      const line = opts.current.source === 'line';
      const pose = line ? poseOf(def.id, unit, main.box) : LEVEL;
      s2.save();
      if ('filter' in s2) s2.filter = pose.filter;
      s2.translate(pose.ax + pose.tx, pose.ay + pose.ty);
      s2.rotate(pose.rot);
      s2.scale(pose.s, pose.s);
      s2.translate(-pose.ax, -pose.ay);
      if (flip) {
        s2.translate(W, 0);
        s2.scale(-1, 1);
      }
      s2.drawImage(v, 0, 0, W, H);
      s2.restore();
      if (pose.shade > 0) {
        const dx = Math.cos(pose.lit) * W * 0.5;
        const dy = Math.sin(pose.lit) * H * 0.5;
        const gr = s2.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy);
        gr.addColorStop(0, `rgba(255,244,228,${(pose.shade * 0.5).toFixed(3)})`);
        gr.addColorStop(0.5, 'rgba(255,244,228,0)');
        gr.addColorStop(0.5, 'rgba(6,10,18,0)');
        gr.addColorStop(1, `rgba(6,10,18,${pose.shade.toFixed(3)})`);
        s2.fillStyle = gr;
        s2.fillRect(0, 0, W, H);
      }
      const box = place(pose, main.box);
      still = [{ box: line ? windowOf(def.id, unit, box) : box, spot: place(pose, main.spot), unit, id: unit, a: 1 }];
      const s = useSim.getState();
      if (shotRef.current) shotRef.current.textContent = fmtClock(s.clock0 + s.t * 1000);
      if (!strip) {
        shotUnit = unit;
        flashAt = now;
        return;
      }
      [cur, old] = [old, cur];
      slid = shotUnit != null;
      settled = false;
      shotUnit = unit;
      shotAt = now;
      // on a fast line the picture and the read make room for the next part
      const rate = unitAt(def.id).rate;
      const cycle = rate > 0 ? 1000 / rate : 1e9;
      slideMs = calm ? 0 : Math.min(SLIDE, cycle * 0.12);
      thinkMs = Math.min(THINK, cycle * 0.2);
      // the gallery keeps the part itself, with a little room round it
      const b = still[0].box;
      const cw = clamp(Math.max(b.w * 1.5, b.h * 1.5), 0.3, 1);
      const cx = clamp(b.x + b.w / 2 - cw / 2, 0, 1 - cw);
      const cy = clamp(b.y + b.h / 2 - cw / 2, 0, 1 - cw);
      thctx.drawImage(target, cx * W, cy * H, cw * W, cw * H, 0, 0, thumb.width, thumb.height);
      pending = { n: unit, url: thumb.toDataURL('image/jpeg', 0.7), ...judge(unit) };
    };
    /** The picture itself: the new still pushing the last one out, then at rest. `e` is how far in it is, 0 to 1. */
    const paintStill = (e: number) => {
      if (!cur || !old || (settled && e >= 1)) return;
      const s2 = stillRef.current?.getContext('2d');
      if (!s2) return;
      settled = e >= 1;
      if (settled) {
        s2.drawImage(cur, 0, 0);
        return;
      }
      // in from the left, the way the row of last parts under the picture moves along
      const x = W - Math.round(W * (1 - e) ** 3);
      s2.drawImage(old, x, 0);
      s2.drawImage(cur, x - W, 0);
      // the edge between one frame and the next
      s2.fillStyle = '#0c0e10';
      s2.fillRect(x - 5, 0, 10, H);
    };
    /** What the model is given: the part cut out of the still. While it is being read, `f` is how far the read has come. */
    const drawInset = (f: number | null) => {
      const main = still[0];
      if (!cur || !main) return;
      const b = main.box;
      const side = clamp(Math.max(b.w * W, b.h * H) * 1.2, 90, H);
      const sx = clamp((b.x + b.w / 2) * W - side / 2, 0, W - side);
      const sy = clamp((b.y + b.h / 2) * H - side / 2, 0, H - side);
      const S = 92 * px;
      // on the side of the picture the part is not on
      const dx = b.x + b.w / 2 > 0.5 ? 12 * px : W - S - 12 * px;
      const dy = (H - S) / 2 - 4 * px;
      ctx.drawImage(cur, sx, sy, side, side, dx, dy, S, S);
      if (f != null) sweep(dx, dy, S, S, f);
      const bad = f == null && !judge(main.id).ok;
      ctx.strokeStyle = bad ? RED : '#fff';
      ctx.lineWidth = (bad ? 2 : 1) * px;
      ctx.strokeRect(dx, dy, S, S);
      ctx.fillStyle = bad ? RED : 'rgba(12,14,16,0.78)';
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
    let clockT = -1;
    let clockAt = 0;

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
        const shown = Math.max(60, canvas.clientWidth);
        px = W / shown;
        // the marks get as many pixels as they are shown at, and no more: less to draw and to put on screen
        const w = clamp(Math.round((shown * (window.devicePixelRatio || 1)) / 16) * 16, 240, W);
        if (Math.abs(w - canvas.width) > canvas.width * 0.2) {
          canvas.width = w;
          canvas.height = Math.round((w * H) / W);
          ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
          fresh = true;
        }
      }

      if (image) {
        // nobody watches the clip in this mode: it stands on the frame the next still will be of
        if (!p || v.readyState < 1) want = null;
        else {
          const n = shotUnit == null ? (u.f < DUE ? u.n - 1 : u.n) : shotUnit >= u.n ? u.n + 1 : u.n;
          if (want?.n !== n) want = frameOf(p, n);
          if (now - lastSync > 110) {
            lastSync = now;
            stand(want.t, p.D);
          }
        }
      } else if (p && v.readyState >= 1) run(p, u, now);
      // The clip time of the frame on screen. The browser reports each frame as it is shown; when it
      // has not for a moment (it skips some when busy), the clip's own clock stands in, so the marks
      // never wait for it.
      const mt = frameT != null && now - frameAt < 60 ? frameT : v.currentTime;
      // the part in the picture: the one the clip is on
      const n = !image && part ? part.n : u.n;

      if (n !== lastUnit) {
        if (lastUnit != null) unitTick = true;
        lastUnit = n;
        if (unitRef.current) unitRef.current.textContent = `part ${n}`;
      }
      // the clock in the corner runs on between two readings of the line's own, and never back
      if (s.t !== clockT) {
        clockT = s.t;
        clockAt = now;
      }
      if (clockRef.current) clockRef.current.textContent = fmtClock(s.clock0 + s.t * 1000 + Math.min(now - clockAt, TICK * 1000 - 1), true);
      if (confRef.current) confRef.current.textContent = r.conf.toFixed(3);

      // The pixels against what the last frames predicted. Reading the picture back costs a stall each
      // time, so only a station's sheet does it; a tile on the camera wall is too small to show it anyway.
      const heat = !image && !compact && opts.current.marks && px < 4.4;
      const gridDue = now - lastGrid > 80;
      if (gridDue && ready && (!compact || !p)) {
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
          // The error takes a few samples to build up after the picture opens, so those set the level.
          // Then the plain average, so it is right within a second, and a slow-moving one after that.
          const share = Math.max(0.015, 1 / Math.max(1, ++sampled - 6));
          usual = usual * (1 - share) + mean * share;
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
          if (want && p) {
            // The clip is on the frame. The first still is taken straight away, so there is a picture
            // (of the part before, when this one has only just arrived); after that, one as each part comes in.
            const there = v.paused && Math.abs(lag(want.t, v.currentTime, p.D)) < 0.06;
            if (there && (want.n < u.n || (want.n === u.n && (shotUnit == null || u.f >= DUE)))) {
              takeStill(now, want.n, tracked ? partsAt(p, v.currentTime, want.i, want.n) : []);
            }
          } else if (!line && u.n !== shotUnit) takeStill(now, u.n, []);
        }
        parts = still;
      } else if (tracked) parts = partsAt(p!, mt, part?.i ?? p!.segOf(mt), n);
      else if (ready) parts = [looseAt(n)];

      // on a station's sheet a still arrives, is read, and only then has a verdict
      const since = now - shotAt;
      const arrive = strip && slid ? slideMs : 0;
      const sliding = strip && since < arrive;
      const read = strip && !sliding && since < arrive + thinkMs ? (since - arrive) / thinkMs : null;
      if (strip) {
        paintStill(sliding ? since / arrive : 1);
        if (!sliding && read == null) file();
      }
      // The marks on the live picture are redrawn when the picture changes, once per frame of the clip
      // and not once per frame of the screen. They move with the picture, and a hall of cameras costs
      // half as much to draw. A picture that is standing still is redrawn a few times a second.
      const coming = clamp((now - cutAt) / (XFADE * 1000), 0, 1); // the marks come in with a picture that has just changed over
      const paint = image || fresh || mt !== paintedT || coming < 1 || now - lastPaint > 250;
      if (paint) {
        fresh = false;
        lastPaint = now;
        paintedT = coming < 1 ? -1 : mt;
        ctx.clearRect(0, 0, W, H);
        if (opts.current.marks && !sliding) {
          if (read != null) for (const part of parts) drawReading(part, read);
          else {
            const judged = parts.map((part) => ({ part, j: judge(part.id) }));
            if (heat) drawHeat(now, gain, judged.filter((x) => !x.j.ok).map((x) => x.part));
            for (const x of judged) drawPart(x.part, x.j, coming);
          }
        }
      }
      if (image) {
        if (!compact) {
          if (opts.current.marks && !sliding) drawInset(read);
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
      trace.push({ e: Math.min(1, (mean / Math.max(3, usual)) * 0.36 * gain), tick: unitTick });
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
      io.disconnect();
      for (const el of players) {
        el.removeEventListener('seeked', reprime);
        const id = vfc.get(el);
        if (id) el.cancelVideoFrameCallback(id);
      }
      // the first player goes back in front, wherever it has got to in the clip
      const first = players[0];
      const spare = players[1];
      if (v !== first) {
        if (!spare.seeking && Number.isFinite(spare.currentTime)) first.currentTime = spare.currentTime;
        if (!spare.paused) first.play().catch(() => {});
      }
      spare.classList.add('off');
      spare.pause();
    };
  }, [def, feed, clip, flip, theme, image, compact]);

  // a new station or method starts its gallery again
  useEffect(() => setShots([]), [stationId, mode]);

  // a part joining the row moves the whole row one place along
  const newest = shots[0]?.n;
  useEffect(() => {
    const row = rowRef.current;
    const first = row?.firstElementChild as HTMLElement | null;
    if (!row || !first || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const step = first.offsetWidth + 4;
    for (const li of row.children) li.animate([{ transform: `translateX(${-step}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
  }, [newest]);

  if (compact) {
    return (
      <div className={`feed-pic compact ${image ? 'img' : ''}`}>
        <video ref={videoRef} muted loop playsInline className={flip ? 'flip' : ''} />
        <video ref={spareRef} muted loop playsInline preload="auto" className={`spare off ${flip ? 'flip' : ''}`} />
        {image && <canvas ref={stillRef} className="still" width={W} height={H} />}
        <canvas ref={overlayRef} width={W / 2} height={H / 2} />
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
        <video ref={spareRef} muted loop playsInline preload="auto" className={`spare off ${flip ? 'flip' : ''}`} />
        {image && <canvas ref={stillRef} className="still" width={W} height={H} />}
        <canvas ref={overlayRef} width={W} height={H} />
        <div className="feed-hud h-tl mono">
          <b>{camId(def)}</b>
          <span>{source === 'device' ? 'device camera' : def.code} · <span ref={unitRef} /></span>
        </div>
        <div className="feed-hud h-tr mono">
          {image ? <><span>still</span><span ref={shotRef} /></> : <><i className="rec" /><span ref={clockRef} /></>}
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
          <ol ref={rowRef}>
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

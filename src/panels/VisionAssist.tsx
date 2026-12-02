// The proposed vision workflow on a station's sheet (docs/guide.md, "Every node is a camera with a
// model behind it"): the three kinds of camera check, a vision-language model that compares a flagged
// part with the approved reference, the operator's review of its label, and the training data
// that review builds.
//
// All of it is scripted for the demo. The two pictures are real frames cut from the station's
// clip; what the model says, the check readings and the counts come from src/data/vision.ts and
// the session's review log. No model is called.

import { useEffect, useState } from 'react';
import { STATION_BY_ID } from '../data/plant';
import { FEEDS, feedManifest, feedTracks, feedUrl, type ClipObject, type FeedDef } from '../data/feeds';
import {
  BATCH_START, CHECK_KINDS, FOOTAGE_HOURS, RETRAIN_EVERY, REVIEWED_BASE, coverage, flawOf, looksOf, pick, workInstruction,
  type CheckKind,
} from '../data/vision';
import { topDefect, useSim } from '../sim/store';
import { usePolicy, useThr } from '../sim/policy';
import { useReview, useReviewed, type Verdict } from '../sim/review';
import './vision-assist.css';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// ---------------------------------------------------------------------------
// Two pictures of the part, cut from the station's clip
// ---------------------------------------------------------------------------

interface Box { x: number; y: number; w: number; h: number }
/** The flagged part, the approved reference, and where on the flagged picture the flaw is marked (shares of the picture). */
interface Shots { flag: string; ref: string; spot: Box }

const PW = 360;
const PH = 270;

function boxAt(o: ClipObject, t: number): Box {
  const ks = o.keys;
  let a = ks[0];
  let b = ks[ks.length - 1];
  for (let i = 0; i < ks.length - 1; i++) {
    if (t >= ks[i][0] && t <= ks[i + 1][0]) {
      a = ks[i];
      b = ks[i + 1];
      break;
    }
  }
  const f = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0;
  const at = (i: 1 | 2 | 3 | 4) => a[i] + (b[i] - a[i]) * f;
  return { x: at(1), y: at(2), w: at(3), h: at(4) };
}

/** A 4:3 window around the part with some of its surroundings, in pixels of the frame. */
function windowOn(b: Box, vw: number, vh: number): Box {
  const ar = PW / PH;
  let h = Math.max(b.h * vh * 1.8, (b.w * vw * 1.8) / ar);
  let w = h * ar;
  if (w > vw) { w = vw; h = w / ar; }
  if (h > vh) { h = vh; w = h * ar; }
  const cx = (b.x + b.w / 2) * vw;
  const cy = (b.y + b.h / 2) * vh;
  return { x: Math.min(vw - w, Math.max(0, cx - w / 2)), y: Math.min(vh - h, Math.max(0, cy - h / 2)), w, h };
}

const when = (el: EventTarget, name: string, ms = 5000) =>
  new Promise<void>((res, rej) => {
    const done = () => { clear(); res(); };
    const fail = () => { clear(); rej(new Error('media did not load')); };
    const timer = window.setTimeout(fail, ms);
    const clear = () => {
      window.clearTimeout(timer);
      el.removeEventListener(name, done);
      el.removeEventListener('error', fail);
    };
    el.addEventListener(name, done);
    el.addEventListener('error', fail);
  });

async function capture(feed: FeedDef, slot: number): Promise<Shots> {
  const [tracks, man] = await Promise.all([feedTracks(), feedManifest()]);
  const meta = man[feed.key];
  const sub = meta?.subject ?? { x: 0.3, y: 0.25, w: 0.4, h: 0.5 };
  const D = meta?.duration ?? 10;
  const tracked = tracks[feed.key]?.objects;
  const objs: ClipObject[] = tracked?.length ? tracked : [{ keys: [[0, sub.x, sub.y, sub.w, sub.h], [D, sub.x, sub.y, sub.w, sub.h]] }];
  const at = (o: ClipObject, share: number) => {
    const a = o.keys[0][0];
    const b = o.keys[o.keys.length - 1][0];
    return Math.min(D - 0.15, Math.max(0.05, a + (b - a) * share));
  };
  // the reference is always the first part in the clip; the flagged one is a later part, or a later moment
  const refObj = objs[0];
  const flagObj = objs[(1 + slot) % objs.length];
  const tRef = at(refObj, 0.2);
  const tFlag = at(flagObj, objs.length > 1 ? 0.5 : 0.45 + 0.18 * slot);

  const canvas = document.createElement('canvas');
  canvas.width = PW;
  canvas.height = PH;
  const ctx = canvas.getContext('2d')!;
  const cut = (src: CanvasImageSource, vw: number, vh: number, o: ClipObject, t: number) => {
    const b = boxAt(o, t);
    const c = windowOn(b, vw, vh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (feed.flip) {
      ctx.translate(PW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(src, c.x, c.y, c.w, c.h, 0, 0, PW, PH);
    const sp = o.spot ?? [0.3, 0.3, 0.4, 0.4];
    const w = (sp[2] * b.w * vw) / c.w;
    const x = ((b.x + sp[0] * b.w) * vw - c.x) / c.w;
    const spot = { x: feed.flip ? 1 - x - w : x, y: ((b.y + sp[1] * b.h) * vh - c.y) / c.h, w, h: (sp[3] * b.h * vh) / c.h };
    return { url: canvas.toDataURL('image/jpeg', 0.84), spot };
  };

  try {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = feedUrl(feed.key, 'mp4');
    v.load();
    await when(v, 'loadeddata');
    const grab = async (o: ClipObject, t: number) => {
      v.currentTime = t;
      await when(v, 'seeked');
      return cut(v, v.videoWidth, v.videoHeight, o, t);
    };
    const ref = await grab(refObj, tRef);
    const flag = await grab(flagObj, tFlag);
    v.removeAttribute('src');
    v.load();
    return { ref: ref.url, flag: flag.url, spot: flag.spot };
  } catch {
    // no video frame to be had: both pictures come from the clip's still
    const img = new Image();
    img.src = feedUrl(feed.key, 'jpg');
    await img.decode();
    const one = cut(img, img.naturalWidth, img.naturalHeight, refObj, tRef);
    return { ref: one.url, flag: one.url, spot: one.spot };
  }
}

const shotCache = new Map<string, Promise<Shots | null>>();

function useShots(id: string, slot: number) {
  const [shots, setShots] = useState<Shots | null>(null);
  useEffect(() => {
    const feed = FEEDS[id];
    if (!feed) return;
    let live = true;
    const key = `${id}:${slot}`;
    let p = shotCache.get(key);
    if (!p) shotCache.set(key, (p = capture(feed, slot).catch(() => null)));
    p.then((s) => live && s && setShots(s));
    return () => {
      live = false;
    };
  }, [id, slot]);
  return shots;
}

/** Text that arrives a few letters at a time after a pause. -1 while the model is still looking. */
function useTyped(text: string, key: string) {
  const [n, setN] = useState(-1);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setN(text.length);
      return;
    }
    setN(-1);
    let i = 0;
    let run = 0;
    const start = window.setTimeout(() => {
      run = window.setInterval(() => {
        i += 3;
        setN(i);
        if (i >= text.length) window.clearInterval(run);
      }, 20);
    }, 850);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(run);
    };
  }, [text, key]);
  return n;
}

// ---------------------------------------------------------------------------
// Flagged part: what the VLM sees against the reference, and the operator's verdict
// ---------------------------------------------------------------------------

const SAVED: Record<Verdict, string> = {
  confirmed: 'label confirmed by the operator',
  corrected: 'label corrected by the operator',
  'false-alarm': 'marked as a false alarm',
};

export function FlagReview({ id }: { id: string }) {
  const def = STATION_BY_ID[id];
  const defects = useSim((s) => Math.round(s.st[id].defects));
  const hot = useSim((s) => s.st[id].effect > 0.02);
  const incidents = useSim((s) => s.incidents);
  const done = useReviewed(id);
  const extra = useReview((s) => s.screened[id] ?? 0);
  const last = useReview((s) => {
    for (let i = s.log.length - 1; i >= 0; i--) if (s.log[i].station === id) return s.log[i];
    return null;
  });

  // the part on the table is the next one nobody has reviewed; everything about it follows from its number
  const k = done;
  const flaws = def.classes.slice(1);
  const top = topDefect(id, incidents);
  const label = !flaws.length ? top : hot && pick(id, k, 1) < 0.85 ? top : flaws[Math.floor(pick(id, k, 2) * flaws.length)];
  const flaw = flawOf(label);
  const check = CHECK_KINDS.find((c) => c.id === flaw.kind)!;
  const score = 0.62 + pick(id, k, 3) * 0.2;
  const serial = `FP-80-${225100 + Math.floor(pick(id, 0, 9) * 700) + k * 4 + Math.floor(pick(id, k, 8) * 3)}`;
  const ago = 1 + Math.floor(pick(id, k, 7) * 6);
  const step = 2 + Math.floor(pick(id, k, 6) * 5);
  const took = 1.4 + pick(id, k, 5) * 0.9;
  const waiting = Math.max(0, defects + extra - done);

  const shots = useShots(id, k % 3);
  const typed = useTyped(flaw.says, `${id}:${k}`);
  const reading = typed < 0;
  const writing = !reading && typed < flaw.says.length;

  const save = (verdict: Verdict, as: string) => useReview.getState().add({ station: id, serial, label: as, verdict });
  const others = flaws.filter((c) => c !== label);

  return (
    <section className="sec va">
      <header className="sec-h">
        <h3>Flagged part · review</h3>
        <span>proposed · scripted in this demo</span>
      </header>
      {waiting === 0 ? (
        <p className="va-none">No flagged part is waiting for review at this station.</p>
      ) : (
        <>
          <div className="va-card">
            <div className="va-shots">
              <figure className="flag">
                <div className="va-pic">
                  {shots && <img src={shots.flag} alt={`Part ${serial} as the camera saw it`} />}
                  {shots && <i className="va-spot" style={{ left: `${shots.spot.x * 100}%`, top: `${shots.spot.y * 100}%`, width: `${shots.spot.w * 100}%`, height: `${shots.spot.h * 100}%` }} />}
                </div>
                <figcaption>
                  <b className="mono">{serial}</b>
                  <span>flagged {ago} min ago</span>
                </figcaption>
              </figure>
              <figure>
                <div className="va-pic">{shots && <img src={shots.ref} alt="Approved reference part" />}</div>
                <figcaption>
                  <b>Approved reference</b>
                  <span className="mono">{workInstruction(def)} · step {step}</span>
                </figcaption>
              </figure>
            </div>
            <div className="va-say">
              <div className="va-who">
                Vision-language model
                <span>{reading ? 'comparing…' : writing ? 'writing…' : `done in ${took.toFixed(1)} s`}</span>
              </div>
              <p className={reading ? 'wait' : ''}>
                {reading ? 'Looking at the flagged part next to the approved reference and the work instruction.' : flaw.says.slice(0, typed)}
                {(reading || writing) && <i className="va-caret" />}
              </p>
              <dl className="va-kv">
                <dt>Suggested label</dt>
                <dd className="mono bad">{label}</dd>
                <dt>Flagged by</dt>
                <dd>{check.model}</dd>
                <dt>Score</dt>
                <dd className="mono">{score.toFixed(2)}</dd>
              </dl>
            </div>
          </div>
          <div className="va-act">
            <button className="btn solid sm" onClick={() => save('confirmed', label)} title="The label is right: save the image with it">Confirm label</button>
            <button className="btn line sm" onClick={() => save('false-alarm', def.classes[0])} title="The part is good: save the image as a good part">False alarm</button>
            {others.length > 0 && (
              <select value="" onChange={(e) => e.target.value && save('corrected', e.target.value)} aria-label="Save with another label">
                <option value="">Other label…</option>
                {others.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            <span className="va-count"><b className="mono">{waiting}</b> waiting</span>
          </div>
        </>
      )}
      {last && (
        <p className="va-saved">
          <b className="mono">{last.serial}</b> saved as <b className="mono">{last.label}</b>: {SAVED[last.verdict]}. The image and its reviewed label are now in this station's training data.
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Camera checks: which kind of model looks for which flaw
// ---------------------------------------------------------------------------

/** Equipment with a stroke, a dimension or a coat thickness to hold: a measurement runs there on every cycle. */
const MEASURED = new Set(['press', 'cnc', 'mill', 'cmm', 'booth', 'pallet']);

export function CameraChecks({ id }: { id: string }) {
  const def = STATION_BY_ID[id];
  const conf = useSim((s) => s.st[id].conf);
  const hot = useSim((s) => s.st[id].effect > 0.02);
  const incidents = useSim((s) => s.incidents);
  const method = usePolicy((s) => s.plan[id]?.method ?? 'video');
  const thr = useThr(id);

  const cov = coverage(def);
  const looks = looksOf(def);
  const [what, nominal, tol, unit, dp] = looks.measure;
  const on: Record<CheckKind, boolean> = {
    motion: cov.motion.length > 0 && method === 'video',
    detect: cov.detect.length > 0,
    measure: cov.measure.length > 0 || MEASURED.has(def.equip),
  };
  // the open flaw pulls down the check that can see it; with none open, every check sits near normal
  const seen = flawOf(topDefect(id, incidents)).kind;
  const hit: CheckKind | null = !hot ? null : on[seen] ? seen : CHECK_KINDS.find((c) => on[c.id])?.id ?? null;
  const wobble = (ch: number) => pick(id, Math.floor(conf * 300), ch) - 0.5;
  const scoreOf = (kind: CheckKind, ch: number) => (hit === kind ? conf : Math.min(0.995, def.baseline + 0.012 + wobble(ch) * 0.008));
  const off = hit === 'measure' ? tol * (0.8 + (1 - conf) * 1.5) : tol * wobble(3) * 0.6;
  const value = nominal === 0 ? Math.abs(off) : nominal - off;

  return (
    <section className="sec va">
      <header className="sec-h">
        <h3>Camera checks</h3>
        <span>picked by what makes each flaw visible</span>
      </header>
      <div className="va-chks">
        {CHECK_KINDS.map((c, i) => {
          const classes = cov[c.id];
          const score = scoreOf(c.id, i + 1);
          const bad = on[c.id] && (c.id === 'measure' ? Math.abs(off) > tol : score < thr);
          return (
            <div key={c.id} className={`va-chk ${on[c.id] ? '' : 'off'} ${bad ? 'bad' : ''}`}>
              <div>
                <b>{c.label}</b>
                <small>{c.model}</small>
              </div>
              <div className="va-chk-w">
                <span>{c.id === 'measure' ? cap(what) : cap(looks[c.id])}</span>
                <small className="mono">
                  {on[c.id] ? classes.join(' · ') || 'every cycle' : c.id === 'motion' && classes.length ? 'needs the video method: this station is on stills' : 'not needed here: no flaw of this kind'}
                </small>
              </div>
              <div className="va-chk-v mono">
                {!on[c.id] ? '—' : c.id === 'measure' ? (
                  <>{value.toFixed(dp)} {unit}<small>{nominal === 0 ? `max ${tol} ${unit}` : `${nominal} ± ${tol}`}</small></>
                ) : (
                  <>{score.toFixed(3)}<small>alert below {thr.toFixed(2)}</small></>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Training data: reviewed examples, unlabelled footage, and screening a new part
// ---------------------------------------------------------------------------

const FIRST_UNITS = 20;
const SENT_TO_REVIEW = 2;

export function TrainingData({ id }: { id: string }) {
  const def = STATION_BY_ID[id];
  const done = useReviewed(id);
  const [scr, setScr] = useState<{ i: number; done: boolean } | null>(null);

  useEffect(() => {
    if (!scr || scr.done) return;
    const h = window.setTimeout(() => {
      const i = scr.i + 1;
      if (i < FIRST_UNITS) return setScr({ i, done: false });
      setScr({ i: FIRST_UNITS, done: true });
      useReview.getState().screen(id, SENT_TO_REVIEW);
    }, 150);
    return () => window.clearTimeout(h);
  }, [scr, id]);

  const total = REVIEWED_BASE + done;
  // the shift starts part-way into a batch, so a couple of reviews are enough to fill it
  const filled = BATCH_START + done;
  const into = filled % RETRAIN_EVERY;
  const started = done > 0 && into === 0; // the batch just filled
  const next = 8 + Math.floor(filled / RETRAIN_EVERY); // v7 is in production
  const wi = workInstruction(def);

  return (
    <section className="sec va">
      <header className="sec-h">
        <h3>Training data</h3>
        <span>proposed · scripted in this demo</span>
      </header>
      <dl className="va-rows">
        <div className="va-row">
          <dt>Reviewed examples</dt>
          <dd>
            <div className="va-prog">
              <b className="mono">{total}</b>
              <div className="bar"><div style={{ width: `${((started ? RETRAIN_EVERY : into) / RETRAIN_EVERY) * 100}%` }} /></div>
              {started
                ? <span className="tag t-fc">detector v{next - 1} training started</span>
                : <span>{RETRAIN_EVERY - into} more {RETRAIN_EVERY - into === 1 ? 'starts' : 'start'} training of detector v{next}</span>}
            </div>
            Each image the operator confirms or corrects above is saved with its label. False alarms are kept too: they teach the detector what a good part looks like.
          </dd>
        </div>
        <div className="va-row">
          <dt>Line footage</dt>
          <dd>
            <b className="mono">{FOOTAGE_HOURS.toLocaleString('en-US')} h</b> of ordinary, unlabelled video from this line. The shared video encoder was adapted on it, so it already knows these parts, this lighting and these camera angles before anyone labels a defect.
          </dd>
        </div>
        <div className="va-row">
          <dt>New part</dt>
          <dd>
            {!scr ? (
              <>A new variant has no defect photos yet. The vision-language model can screen its first {FIRST_UNITS} units against 6 approved photos and work instruction <span className="mono">{wi}</span>.</>
            ) : !scr.done ? (
              <div className="va-prog">
                <span>Screening unit <b className="mono">{scr.i + 1}</b> of {FIRST_UNITS}</span>
                <div className="bar"><div style={{ width: `${((scr.i + 1) / FIRST_UNITS) * 100}%` }} /></div>
              </div>
            ) : (
              <><b>{FIRST_UNITS} units screened.</b> {FIRST_UNITS - SENT_TO_REVIEW} agree with the approved photos; {SENT_TO_REVIEW} differ and are waiting in the review queue above.</>
            )}
            <div>
              <button className="btn line sm" disabled={!!scr && !scr.done} onClick={() => setScr({ i: 0, done: false })}>
                {scr?.done ? 'Screen the next 20' : 'Screen the first units'}
              </button>
            </div>
          </dd>
        </div>
      </dl>
    </section>
  );
}

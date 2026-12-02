// Ripple: one flaw at three altitudes, and which fault to fix first.
//
// Beside the timelines every open fault is ranked by what fixing it saves, with
// the first thing to do about it and the machines where faults stack on each other.
// A fault can be fixed from here: approving its actions sends them, and the lanes
// clear in the order the flaw travelled.
//
// Three tiers of timelines share one clock. The plant has two lanes (its
// quality index and the money at risk), every hall has one, every machine has
// one. Colour appears only where something has left its own normal, so a flaw
// reads as a stain that starts in one machine lane, lifts its hall lane and
// then moves the plant. A hall opens into its machines in place, and the view
// can follow the flaw, opening each hall as it is reached.
//
// The tiers agree on when. A machine's lane colours at the moment the flaw's
// route arrives there, its hall lane is the outline of its machines' lanes, and
// every numbered stop sits on the clock where it happened: a check that passed
// the parts as an outlined stop with no stain, the field where the money moved.

import { useEffect, useRef, useState } from 'react';
import { CAMS, HALLS, HALL_BY_ID, STATIONS, STATION_BY_ID, stationsOf, type HallId } from '../data/plant';
import { SCENARIO_BY_ID, type Scenario } from '../data/scenarios';
import { TICK, TIME_SCALE, activeIncidents, hallSummary, nodeState, plantMin, useSim, type IncidentRT } from '../sim/store';
import { BLAST, DRIFT, STEP_LABEL, isHit, plantReach, rankFaults, stepClass, stepFrom, stepLabel, stepStates, wentPast, type RankedFault, type StepState } from '../sim/ripple';
import { CAP, PQI_BAND, ageAt, at, fitSpan, onTape, stopAt, story, tape, tapeLen } from '../sim/tape';
import { fmtSEK, sek as sekShort } from '../sim/money';
import { selectStation } from '../map/dynamic';
import { SOURCE } from '../panels/CaseFile';
import { approveRemote, onDatabricks } from '../agent/dbx';
import { Icon } from '../components/Icon';
import { useUI } from '../sim/ui';
import { usePolicy } from '../sim/policy';

type Sim = ReturnType<typeof useSim.getState>;

const ROW = 15;
const GAP = 1;
const MSTRIP = 4; // bottom of each machine lane: the machine's own drift
const MARKS = 30; // room above the plant lanes for the numbered stops
const TIER = 24; // between the plant lanes and the halls
const AXIS = 26;
const HALL_GAP = 5;
const SEC_PER_MIN = 60 / TIME_SCALE; // sim seconds in one plant minute

type View = 'follow' | 'plant' | 'halls' | 'machines';
const VIEWS: { id: View; label: string; hint: string }[] = [
  { id: 'follow', label: 'Follow the flaw', hint: 'Each hall opens into its machines when the flaw reaches it' },
  { id: 'plant', label: 'Plant', hint: 'The plant as a whole, halls as thin lanes' },
  { id: 'halls', label: 'Halls', hint: 'One timeline per hall' },
  { id: 'machines', label: 'Machines', hint: 'One timeline per machine' },
];
/** Lane heights at each altitude: a plant lane, then a hall lane. */
const SHAPE: Record<View, { pk: number; hh: number }> = {
  follow: { pk: 60, hh: 24 },
  plant: { pk: 124, hh: 14 },
  halls: { pk: 60, hh: 38 },
  machines: { pk: 46, hh: 20 },
};

const HALL_ROWS = HALLS.map((h) => ({ id: h.id, list: stationsOf(h.id) }));
const PQI_N = CAMS.reduce((a, d) => a + d.baseline, 0) / CAMS.length; // the index when nothing is wrong

interface Box {
  y: number;
  h: number;
}
interface Lay {
  H: number;
  index: Box;
  money: Box;
  tierY: number;
  halls: { id: HallId; y: number; h: number; open: number; rows: { id: string; y: number; h: number }[] }[];
  axisY: number;
}

function layout(pk: number, hh: number, open: Record<HallId, number>): Lay {
  let y = MARKS;
  const index = { y, h: pk };
  y += pk + 6;
  const money = { y, h: pk };
  y += pk;
  const tierY = y;
  y += TIER;
  const halls = HALL_ROWS.map(({ id, list }) => {
    const o = open[id];
    const top = y;
    y += hh + 3 * o;
    const rows = list.map((d) => {
      const r = { id: d.id, y, h: ROW * o };
      y += (ROW + GAP) * o;
      return r;
    });
    y += HALL_GAP + 5 * o;
    return { id, y: top, h: hh, open: o, rows };
  });
  return { H: Math.ceil(y + AXIS), index, money, tierY, halls, axisY: Math.ceil(y) };
}

/** When a flaw first measurably landed in each hall. */
function hallOnsets(s: Sim) {
  const out = {} as Record<HallId, number | null>;
  for (const { id, list } of HALL_ROWS) {
    let t: number | null = null;
    for (const d of list) {
      const h = s.st[d.id].hitAt;
      if (h != null && (t == null || h < t)) t = h;
    }
    out[id] = t;
  }
  return out;
}

type Over = Partial<Record<HallId, boolean>>;

function wantOpen(view: View, over: Over, onsets: Record<HallId, number | null>, td: number) {
  const out = {} as Record<HallId, number>;
  for (const h of HALLS) {
    const on = onsets[h.id];
    const auto = view === 'machines' || (view === 'follow' && on != null && on <= td);
    out[h.id] = (over[h.id] ?? auto) ? 1 : 0;
  }
  return out;
}

/** Incidents already played back on arrival, so coming back to the page does not play them again. */
const played = new Set<string>();
type Playing = false | 'arrival' | 'full';
const storyKey = (st: NonNullable<ReturnType<typeof story>>) => st.list.map((i) => `${i.id}@${i.start}`).join();
/** Arriving while a flaw has been travelling for a while: it is played back once, quickly, before going live. */
function arrivalDue() {
  const s = useSim.getState();
  const st = story(s);
  if (!st || s.t - st.start < 20 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return !played.has(storyKey(st));
}

const offNormal = (r: Sim['st'][string]) => r.status !== 'ok' || r.mstatus !== 'ok' || r.effect > DRIFT || r.meff > DRIFT;
const fmtMin = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${Math.round(m % 60)}` : ''}`);

export function Ripple() {
  const incidents = useSim((s) => s.incidents);
  const st = useSim((s) => s.st);
  const support = useSim((s) => s.support);
  const canPlay = useSim((s) => story(s) != null);
  const [view, setView] = useState<View>('follow');
  const [over, setOver] = useState<Over>({});
  const [playing, setPlaying] = useState<Playing>(() => (arrivalDue() ? 'arrival' : false));
  const [hot, setHot] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const t = useSim((s) => s.t);
  // re-rank when the inspection plan changes, since each station is judged against its own limit
  usePolicy((s) => s.plan);
  usePolicy((s) => s.offset);
  const ranked = rankFaults({ incidents, st, support, t });
  // the fault whose prices and route are spelled out: the one picked, else the one most worth fixing
  const shown = ranked.find((f) => f.sc.id === pick) ?? ranked[0];

  useEffect(() => {
    if (!canPlay) setPlaying(false);
  }, [canPlay]);

  // whatever is travelling now has been seen: coming back to the page will not play it again
  useEffect(() => {
    const st0 = story(useSim.getState());
    if (st0) played.add(storyKey(st0));
  }, [incidents]);

  return (
    <main className="page ripple-page">
      <header className="pg-head">
        <div className="pg-title">
          <h1>Ripple</h1>
        </div>
        <div className="rp-ctl">
          <div className="seg rp-seg">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                className={view === v.id ? 'on' : ''}
                title={v.hint}
                onClick={() => {
                  setView(v.id);
                  setOver({});
                }}
              >
                {v.label}
              </button>
            ))}
          </div>
          <button className={`btn line rp-play ${playing ? 'on' : ''}`} disabled={!canPlay} onClick={() => setPlaying(playing ? false : 'full')} title="Play the incident back from the calm before it">
            <Icon name="play" size={12} />
            {playing ? 'Stop' : 'Replay'}
          </button>
        </div>
      </header>

      <div className="rp-body">
        <section className="seis">
          <header className="seis-h">
            <h2>Plant, halls, machines</h2>
            <div className="seis-key">
              <span><i className="k-dev" />parts off normal</span>
              <span><i className="k-breach" />machine off normal</span>
              <span><i className="k-expo" />suspect pumps pass through (station is fine)</span>
              <span><i className="k-fc" />predicted to cross its limit</span>
              <span><i className="k-route" />the flaw's route</span>
            </div>
          </header>
          <Timeline
            view={view}
            over={over}
            toggle={(id, to) => setOver((o) => ({ ...o, [id]: to }))}
            playing={playing}
            onPlayed={() => setPlaying(false)}
            hot={hot}
            setHot={setHot}
          />
        </section>

        <aside className="rp-side">
          <FixFirst ranked={ranked} incidents={incidents} shown={shown?.sc.id ?? null} pick={setPick} hot={hot} setHot={setHot} />
          {shown && <IncidentSide key={shown.sc.id} sc={shown.sc} states={shown.states} hot={hot} setHot={setHot} />}
          <Blast />
        </aside>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------

interface Anim {
  pk: number;
  hh: number;
  open: Record<HallId, number>;
  span: number; // sim seconds between the left edge and the now line
  T1: number; // the sim time under the now line
  lo: number; // bottom of the index scale
  top: number; // top of the money scale
  playT: number | null; // replay: the time the playhead is at
  play: { t0: number; wait: number; dur: number; hold: number; from: number; to: number; span: number } | null;
  hover: { x: number; y: number } | null;
  marks: { x: number; y: number; key: string }[];
  last: number;
  tickAt: number;
}

interface TimelineProps {
  view: View;
  over: Over;
  toggle: (id: HallId, to: boolean) => void;
  playing: Playing;
  onPlayed: () => void;
  hot: string | null;
  setHot: (k: string | null) => void;
}

function Timeline(props: TimelineProps) {
  const theme = useUI((s) => s.theme);
  const st = useSim((s) => s.st);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const qiBox = useRef<HTMLDivElement>(null);
  const qiRef = useRef<HTMLElement>(null);
  const qiSub = useRef<HTMLElement>(null);
  const sekBox = useRef<HTMLDivElement>(null);
  const sekRef = useRef<HTMLElement>(null);
  const sekSub = useRef<HTMLElement>(null);
  const P = useRef(props);
  P.current = props;

  const anim = useRef<Anim | null>(null);
  if (!anim.current) {
    const s = useSim.getState();
    anim.current = {
      ...SHAPE[props.view],
      open: wantOpen(props.view, props.over, hallOnsets(s), props.playing ? -Infinity : s.t),
      span: fitSpan(s, story(s)),
      T1: tape.t,
      lo: PQI_N - 0.016,
      top: 200_000,
      playT: null,
      play: null,
      hover: null,
      marks: [],
      last: 0,
      tickAt: 0,
    };
  }
  const A = anim.current;
  const [lay, setLay] = useState(() => layout(A.pk, A.hh, A.open));
  const layRef = useRef(lay);
  const api = useRef<{ kick: () => void; play: (quick: boolean) => void; stop: () => void } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const tip = tipRef.current!;
    const ctx = canvas.getContext('2d')!;
    const MONO = "500 10px 'IBM Plex Mono', ui-monospace, monospace";
    const SANS = "500 10.5px 'Archivo Variable', Archivo, system-ui, sans-serif";
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // colours are read from the page when drawing, so a theme switch is picked up on the next frame
    let ink = '';
    let ink3 = '';
    let red = '';
    let amberInk = '';
    let blue = '';
    let green = '';
    let rule = '';
    let onInk = '';
    let onRed = '';
    let hatch: CanvasPattern | null = null;
    let themed: string | undefined;
    const colours = () => {
      const key = document.documentElement.dataset.theme ?? '';
      if (key === themed) return;
      themed = key;
      const css = getComputedStyle(document.documentElement);
      const C = (n: string) => css.getPropertyValue(n).trim();
      ink = C('--ink');
      ink3 = C('--ink-3');
      red = C('--red');
      amberInk = C('--amber-ink');
      blue = C('--blue');
      green = C('--green');
      rule = C('--rule');
      onInk = C('--on-ink');
      onRed = C('--on-red');
      const p = document.createElement('canvas');
      p.width = p.height = 6;
      const x = p.getContext('2d')!;
      x.strokeStyle = C('--amber');
      x.lineWidth = 1.6;
      x.beginPath();
      x.moveTo(-1, 7);
      x.lineTo(7, -1);
      x.moveTo(-4, 4);
      x.lineTo(4, -4);
      x.moveTo(2, 10);
      x.lineTo(10, 2);
      x.stroke();
      hatch = ctx.createPattern(p, 'repeat');
    };

    const tx: number[] = [];
    const tv: number[] = [];
    let raf = 0;

    /** Draws one frame. `k` is how far eased values move toward their targets. Returns true while something is still moving. */
    const draw = (k: number): boolean => {
      let busy = false;
      const ease = (cur: number, tgt: number, eps: number) => {
        const d = tgt - cur;
        if (Math.abs(d) < eps) return tgt;
        busy = true;
        return cur + d * k;
      };
      const s = useSim.getState();
      const w = wrap.clientWidth;
      if (!w) return false;
      colours();
      const L = layRef.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.round(w * dpr);
      const ch = Math.round(L.H * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
        canvas.style.height = `${L.H}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, L.H);
      ctx.lineJoin = 'round';

      const narrow = w < 430;
      const G = narrow ? 30 : 42; // the gutter on the right holds each lane's reading
      const pw = w - G;
      const nowX = Math.round(pw * (narrow ? 0.87 : 0.82));
      const now = tape.t;
      const n = tapeLen();
      const T1 = A.T1;
      const span = A.span;
      const X = (t: number) => nowX - ((T1 - t) / span) * nowX;
      const live = A.playT == null;
      const Td = A.playT ?? now;
      const edgeT = live ? Math.min(now, T1) : Math.min(Td, now);
      const edgeX = Math.max(0, Math.min(nowX, X(edgeT)));
      const base = tape.count - 1;
      const maxAge = Math.min(n - 1, Math.ceil((now - (T1 - span)) / TICK) + 1);
      const minAge = Math.max(0, Math.min(n - 1, Math.floor((now - edgeT) / TICK)));
      const pxPerMin = (nowX / span) * SEC_PER_MIN;
      const stry = story(s);
      const hot = P.current.hot;

      // a heat strip: each sample is a cell, snapped to whole screen pixels so cells never overlap or leave seams
      const snap = (x: number) => Math.round(x * dpr) / dpr;
      const strip = (ser: Float32Array, y: number, h: number, a0: number, a1: number, mul: number) => {
        let pend = 0;
        let xp = snap(X(now - (maxAge + 1) * TICK));
        for (let a = maxAge; a >= minAge; a--) {
          const v = ser[(base - a) % CAP];
          if (v > pend) pend = v;
          const x1 = Math.min(edgeX, snap(X(now - a * TICK)));
          if (x1 <= xp) continue;
          if (pend > 0 && x1 > 0) {
            const x0 = Math.max(0, xp);
            ctx.globalAlpha = (a0 + pend * (a1 - a0)) * mul;
            ctx.fillRect(x0, y, x1 - x0, h);
          }
          pend = 0;
          xp = x1;
        }
        ctx.globalAlpha = 1;
      };
      // a line: one point per pixel at most. mode 1 keeps the highest value in a pixel, 0 the latest
      const trace = (ser: Float32Array, mode: 0 | 1) => {
        tx.length = 0;
        tv.length = 0;
        let px = -1e9;
        for (let a = maxAge; a >= minAge; a--) {
          const x = Math.min(edgeX, X(now - a * TICK));
          const v = ser[(base - a) % CAP];
          if (x - px < 1 && tx.length) {
            const i = tv.length - 1;
            tv[i] = mode ? Math.max(tv[i], v) : v;
            continue;
          }
          tx.push(x);
          tv.push(v);
          px = x;
        }
      };
      const track = (b: Box, a = 1) => {
        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.06 * a;
        ctx.fillRect(0, b.y, nowX, b.h);
        ctx.globalAlpha = 0.028 * a;
        ctx.fillRect(nowX + 1, b.y, pw - nowX - 1, b.h);
        ctx.globalAlpha = 1;
      };
      // right of the now line: what has not happened yet. A lane past its limit stays past it, one
      // that is off its normal stays off, and one that is still fine has suspect pumps on their way
      const ahead = (b: Box, kind: 'breach' | 'off' | 'expo' | null, forecast: number | null, a = 1) => {
        if (!live) return;
        const fx = nowX + 1;
        const fw = pw - fx;
        if (kind === 'breach' || kind === 'off') {
          ctx.fillStyle = red;
          ctx.globalAlpha = (kind === 'breach' ? 0.16 : 0.07) * a;
          ctx.fillRect(fx, b.y, fw, b.h);
        } else if (kind === 'expo' && hatch) {
          ctx.fillStyle = hatch;
          ctx.globalAlpha = 0.6 * a;
          ctx.fillRect(fx, b.y, fw, b.h);
        }
        ctx.globalAlpha = a;
        if (forecast != null && b.h > 6) {
          const x = Math.min(pw - 6, nowX + forecast * pxPerMin);
          const my = b.y + b.h / 2;
          const r = Math.min(5.5, b.h / 2 - 1);
          ctx.fillStyle = blue;
          ctx.fillRect(fx, my - 0.75, x - fx, 1.5);
          ctx.beginPath();
          ctx.moveTo(x, my - r);
          ctx.lineTo(x + 5, my);
          ctx.lineTo(x, my + r);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      };
      const reading = (text: string, b: Box, color: string, a = 1) => {
        ctx.font = MONO;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = color;
        ctx.globalAlpha = a;
        ctx.fillText(text, pw + 6, b.y + b.h / 2 + 0.5);
        ctx.globalAlpha = 1;
      };

      // the pointer: which moment, which lane
      let hoverT: number | null = null;
      const hv = A.hover;
      if (hv && hv.x >= 0 && hv.x <= edgeX + 1 && hv.y > MARKS - 4 && hv.y < L.axisY) hoverT = Math.min(now, T1 - ((nowX - hv.x) / nowX) * span);
      const av = hoverT != null ? ageAt(hoverT) : live ? 0 : ageAt(Td); // the sample the readings show
      const scrub = hoverT != null || !live;

      // ---- plant: quality index
      {
        const b = L.index;
        track(b);
        trace(tape.pqi, 0);
        let lo = Infinity;
        for (const v of tv) if (v < lo) lo = v;
        A.lo = ease(A.lo, Math.min(PQI_N - 0.016, lo - 0.004), 0.0002);
        const hi = PQI_N + 0.008;
        const Y = (v: number) => b.y + 5 + ((hi - v) / (hi - A.lo)) * (b.h - 10);
        const yn = Y(PQI_N);
        // its normal: a band the index wanders inside when nothing is wrong
        const yb = Math.round(Y(PQI_N - PQI_BAND));
        const yt = Math.round(Y(PQI_N + PQI_BAND));
        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.07;
        ctx.fillRect(0, yt, pw, yb - yt);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = ink3;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(0, yb + 0.5);
        ctx.lineTo(pw, yb + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
        if (tx.length > 1) {
          const e = tx.length - 1;
          ctx.fillStyle = red;
          ctx.globalAlpha = 0.3;
          ctx.beginPath();
          ctx.moveTo(tx[0], yb);
          for (let i = 0; i <= e; i++) ctx.lineTo(tx[i], Math.max(yb, Y(tv[i])));
          ctx.lineTo(tx[e], yb);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let i = 0; i <= e; i++) (i ? ctx.lineTo(tx[i], Y(tv[i])) : ctx.moveTo(tx[i], Y(tv[i])));
          ctx.stroke();
          ctx.fillStyle = ink;
          ctx.beginPath();
          ctx.arc(tx[e], Y(tv[e]), 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        reading((PQI_N * 100).toFixed(1), { y: yn - 5, h: 10 }, ink3);
      }

      // ---- plant: money at risk
      let sekNow = 0;
      {
        const b = L.money;
        track(b);
        trace(tape.sek, 1);
        let mx = 0;
        for (const v of tv) if (v > mx) mx = v;
        let expo = 0;
        if (stry) for (const inc of stry.list) if (inc.resolvedAt == null) expo += SCENARIO_BY_ID[inc.id].impact.exposure;
        A.top = ease(A.top, Math.max(expo, mx, 200_000) * 1.12, 400);
        const y0 = b.y + b.h;
        const Y = (v: number) => y0 - 1 - (v / A.top) * (b.h - 9);
        const e = tx.length - 1;
        if (e > 0) {
          ctx.fillStyle = red;
          ctx.globalAlpha = 0.26;
          ctx.beginPath();
          ctx.moveTo(tx[0], y0);
          for (let i = 0; i <= e; i++) ctx.lineTo(tx[i], tv[i] > 0 ? Y(tv[i]) : y0);
          ctx.lineTo(tx[e], y0);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = red;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          let pen = false;
          for (let i = 0; i <= e; i++) {
            if (tv[i] <= 0) {
              pen = false;
              continue;
            }
            if (!pen) {
              ctx.moveTo(tx[Math.max(0, i - 1)], i ? y0 - 1 : Y(tv[i]));
              pen = true;
            }
            ctx.lineTo(tx[i], Y(tv[i]));
          }
          ctx.stroke();
          sekNow = tv[e];
          if (sekNow > 0) {
            ctx.fillStyle = red;
            ctx.beginPath();
            ctx.arc(tx[e], Y(sekNow), 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (expo > 0) {
          // the full exposure: where the line ends up if nothing is done
          const ye = Y(expo);
          reading(sekShort(expo), { y: ye - 5, h: 10 }, ink3);
          ctx.fillStyle = rule;
          ctx.fillRect(pw - 3, Math.round(ye), 3, 1);
          if (live && expo > sekNow * 1.02) {
            ctx.strokeStyle = red;
            ctx.lineWidth = 1.4;
            ctx.globalAlpha = 0.75;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(nowX + 2, Y(sekNow));
            ctx.lineTo(pw - 4, ye);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
            if (b.h > 40) {
              ctx.font = SANS;
              ctx.textAlign = 'right';
              ctx.textBaseline = 'alphabetic';
              ctx.fillStyle = red;
              ctx.fillText(narrow ? 'if left' : 'if nothing is done', pw - 5, y0 - 5);
            }
          }
        }
      }

      // ---- halls, and their machines where a hall is open
      const nodeY: Record<string, number> = {};
      for (const hl of L.halls) {
        const sum = hallSummary(hl.id, s.st);
        track(hl);
        trace(tape.hall[hl.id], 1);
        const e = tx.length - 1;
        if (e > 0) {
          const y0 = hl.y + hl.h;
          const Y = (v: number) => y0 - 2 - v * (hl.h - 4);
          ctx.fillStyle = red;
          ctx.globalAlpha = 0.3;
          ctx.beginPath();
          ctx.moveTo(tx[0], y0);
          for (let i = 0; i <= e; i++) ctx.lineTo(tx[i], tv[i] > 0 ? Y(tv[i]) : y0);
          ctx.lineTo(tx[e], y0);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = red;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          let pen = false;
          for (let i = 0; i <= e; i++) {
            if (tv[i] <= 0) {
              pen = false;
              continue;
            }
            if (!pen) {
              ctx.moveTo(tx[Math.max(0, i - 1)], i ? y0 : Y(tv[i]));
              pen = true;
            }
            ctx.lineTo(tx[i], Y(tv[i]));
          }
          ctx.stroke();
        }
        let fc: number | null = null;
        for (const r of hl.rows) {
          const f = s.st[r.id].forecast;
          if (f != null && (fc == null || f < fc)) fc = f;
        }
        ahead(hl, sum.state === 'alert' ? 'breach' : hl.rows.some((r) => offNormal(s.st[r.id])) ? 'off' : sum.risks > 0 ? 'expo' : null, fc);
        {
          // the hall's reading: its quality index, or machine health where it has no cameras
          let q = 0;
          let cams = 0;
          let hsum = 0;
          for (const r of hl.rows) {
            const def = STATION_BY_ID[r.id];
            hsum += def.health - at(tape.mdev[r.id], av);
            if (def.machineOnly) continue;
            q += def.baseline - at(tape.dev[r.id], av);
            cams++;
          }
          const off = at(tape.hall[hl.id], av) > 0;
          const color = scrub ? (off ? red : ink3) : sum.state === 'alert' || sum.state === 'warn' ? red : ink3;
          reading(cams ? (q / cams).toFixed(2) : `${((hsum / hl.rows.length) * 100).toFixed(0)}%`, hl, color);
        }

        for (const r of hl.rows) {
          nodeY[r.id] = hl.y + hl.h / 2 + (r.y + r.h / 2 - hl.y - hl.h / 2) * hl.open;
          if (hl.open < 0.03) continue;
          const def = STATION_BY_ID[r.id];
          const rt = s.st[r.id];
          const o = hl.open;
          const ms = MSTRIP * o;
          track(r, o);
          ctx.fillStyle = red;
          strip(tape.heat[r.id], r.y, r.h - ms, 0.14, 1, o);
          ctx.fillStyle = ink;
          strip(tape.mheat[r.id], r.y + r.h - ms, ms, 0.25, 1, o);
          ahead(r, rt.status === 'alert' || rt.mstatus === 'fault' ? 'breach' : offNormal(rt) ? 'off' : rt.risk ? 'expo' : null, rt.forecast, o);
          if (o > 0.6) {
            const p = at(tape.dev[r.id], av);
            const m = at(tape.mdev[r.id], av);
            const state = nodeState(rt);
            // under the pointer a reading is red exactly where its lane is stained
            const color = scrub ? (at(tape.heat[r.id], av) > 0 || at(tape.mheat[r.id], av) > 0 ? red : ink3) : state === 'alert' || state === 'warn' ? red : ink3;
            reading(def.machineOnly ? `${((def.health - m) * 100).toFixed(0)}%` : (def.baseline - p).toFixed(2), r, color, (o - 0.6) / 0.4);
          }
        }
      }

      // ---- the route of each flaw, onset to onset, and its numbered stops
      A.marks.length = 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, pw, L.H);
      ctx.clip();
      // `cls` is what the stop is in the list beside the timelines, so the two read the same
      const landed: { key: string; n: number; t: number; cls: string; seen: boolean; yTo: number; lane: boolean; a: number }[] = [];
      const coming: { key: string; n: number; cls: string; a: number }[] = [];
      // with several flaws on screen, pointing at one fades the others
      const hotInc = hot ? hot.split(':')[0] : null;
      if (stry) {
        for (const inc of stry.list) {
          const sc = SCENARIO_BY_ID[inc.id];
          const states = stepStates(sc, inc, s.st, s.support);
          const fade = hotInc && hotInc !== sc.id ? 0.22 : 1;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.4;
          ctx.globalAlpha = fade;
          const when = sc.steps.map((_, i) => stopAt(sc, inc, i, s.st, Td));
          sc.steps.forEach((step, i) => {
            const key = `${sc.id}:${i}`;
            const to = s.st[step.node];
            const w = when[i];
            if (!w) {
              if (inc.resolvedAt == null) coming.push({ key, n: i + 1, cls: stepClass(step, states[i]), a: fade });
              return;
            }
            const t = w.t;
            // once the fix has cleared a stop it is cleared, seen there or not
            const cls = stepClass(step, states[i], !w.seen && states[i] !== 'cleared');
            landed.push({ key, n: i + 1, t, cls, seen: w.seen, yTo: to ? nodeY[step.node] : L.money.y + L.money.h, lane: !!to, a: fade });
            if (!to) return;
            // the route runs from the stop before it, seen there or not
            const fromId = stepFrom(sc, i);
            const fi = sc.steps.findIndex((x) => x.node === fromId);
            const tFrom = !fromId || !s.st[fromId] ? null : fi >= 0 ? when[fi]?.t : s.st[fromId].hitAt;
            if (!fromId || tFrom == null || tFrom > Td) return;
            const x0 = X(tFrom);
            const x1 = X(t);
            const y0 = nodeY[fromId];
            const y1 = nodeY[step.node];
            const mid = (x0 + x1) / 2;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.bezierCurveTo(mid, y0, mid, y1, x1, y1);
            ctx.stroke();
          });
          ctx.globalAlpha = 1;
        }
      }
      landed.sort((a, b) => a.t - b.t);
      const MY = 11;
      // filled where the flaw was seen, outlined where it was not: still to come, or a check that passed it
      const box = (x: number, n: number, cls: string, key: string, solid: boolean, a: number) => {
        ctx.globalAlpha = a;
        const col = cls === 'cause' ? ink : cls === 'exposed' || cls === 'passed' ? amberInk : cls === 'cleared' ? green : cls === 'pending' ? ink3 : red;
        ctx.font = "600 10px 'IBM Plex Mono', ui-monospace, monospace";
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (solid) {
          ctx.fillStyle = col;
          ctx.fillRect(x - 7.5, MY - 7.5, 15, 15);
          ctx.fillStyle = cls === 'cause' ? onInk : onRed;
        } else {
          ctx.strokeStyle = col;
          ctx.lineWidth = 1;
          ctx.strokeRect(x - 7, MY - 7, 14, 14);
          ctx.fillStyle = col;
        }
        ctx.fillText(String(n), x, MY + 0.5);
        ctx.globalAlpha = 1;
        if (hot === key) {
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x - 10, MY - 10, 20, 20);
        }
        A.marks.push({ x, y: MY, key });
      };
      let free = -1e9;
      for (const m of landed) {
        const x = X(m.t);
        if (x < -4) continue;
        const bx = Math.max(x, free, 8);
        free = bx + 17;
        // a leader from the stop down to the lane it landed in
        ctx.strokeStyle = ink;
        ctx.globalAlpha = hot === m.key ? 0.95 : 0.34 * m.a;
        ctx.lineWidth = 1;
        if (hot !== m.key) ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(bx, MY + 8);
        ctx.lineTo(Math.round(x) + 0.5, MARKS - 4);
        ctx.lineTo(Math.round(x) + 0.5, m.yTo);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        if (m.lane && m.a === 1) {
          ctx.fillStyle = ink;
          ctx.beginPath();
          ctx.arc(x, m.yTo, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = onInk;
          ctx.beginPath();
          // a ring where the flaw went past unseen, a dot where the lane begins to colour
          ctx.arc(x, m.yTo, m.seen ? 1.4 : 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        box(bx, m.n, m.cls, m.key, m.cls !== 'passed', m.a);
      }
      if (live) {
        let x = Math.max(nowX + 16, free);
        for (const m of coming) {
          if (x > pw - 9) break;
          box(x, m.n, m.cls, m.key, false, m.a);
          x += 19;
        }
      }
      ctx.restore();

      // ---- the clock: now line, playhead, axis
      const axis = L.axisY;
      ctx.font = MONO;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'center';
      const steps = [1, 2, 5, 10, 15, 30, 60, 120, 240];
      const stepMin = steps.find((m) => m * pxPerMin >= (narrow ? 52 : 68)) ?? 240;
      const xNow = live && Math.abs(now - T1) < 1.5 ? nowX : X(now);
      // labels step aside for the time shown under the playhead or the pointer
      const pillAt = !live ? X(Td) : hoverT != null && hv ? hv.x : null;
      const clear = (x: number) => pillAt == null || Math.abs(x - pillAt) > 58;
      for (let m = stepMin; ; m += stepMin) {
        const x = xNow - m * pxPerMin;
        if (x < 16) break;
        if (x > pw - 16) continue;
        ctx.fillStyle = rule;
        ctx.fillRect(Math.round(x), axis + 2, 1, 4);
        ctx.fillStyle = ink3;
        if (clear(x)) ctx.fillText(`−${fmtMin(m)}`, x, axis + 10);
      }
      if (live) {
        for (let m = stepMin; xNow + m * pxPerMin < pw - 14; m += stepMin) {
          const x = xNow + m * pxPerMin;
          ctx.fillStyle = rule;
          ctx.fillRect(Math.round(x), axis + 2, 1, 4);
          ctx.fillStyle = ink3;
          ctx.fillText(`+${m < 60 ? m : fmtMin(m)}`, x, axis + 10);
        }
      }
      if (xNow <= pw) {
        ctx.fillStyle = ink;
        ctx.globalAlpha = live ? 1 : 0.4;
        ctx.fillRect(Math.round(xNow), MARKS - 6, 1, axis + 5 - MARKS + 6);
        if (clear(xNow)) ctx.fillText('now', xNow, axis + 10);
        ctx.globalAlpha = 1;
      }
      const pill = (x: number, text: string) => {
        ctx.font = MONO;
        const tw = ctx.measureText(text).width + 10;
        const px = Math.max(0, Math.min(pw - tw, x - tw / 2));
        ctx.fillStyle = ink;
        ctx.fillRect(px, axis + 7, tw, 15);
        ctx.fillStyle = onInk;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, px + 5, axis + 15);
      };
      const ago = (t: number) => {
        const m = plantMin(now - t);
        return m < 0.5 ? 'now' : `−${fmtMin(m)}`;
      };
      if (!live) {
        const x = X(Td);
        ctx.fillStyle = ink;
        ctx.fillRect(Math.round(x) - 0.5, MARKS - 6, 2, axis + 5 - MARKS + 6);
        pill(x, ago(Td));
      }

      // ---- the pointer: a line through every lane, and what it is over
      let tipOn = false;
      const mark = hv ? A.marks.find((m) => Math.abs(m.x - hv.x) <= 9 && Math.abs(m.y - hv.y) <= 10) : undefined;
      if (hv && mark) {
        const [id, i] = mark.key.split(':');
        const step = SCENARIO_BY_ID[id].steps[Number(i)];
        setTip(tip, `${Number(i) + 1} · ${step.title}`, step.lag, step.what, '');
        tipOn = true;
      } else if (hv && hoverT != null) {
        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(Math.round(hv.x), MARKS - 6, 1, axis + 5 - MARKS + 6);
        ctx.globalAlpha = 1;
        pill(hv.x, ago(hoverT));
        const lane = laneAt(L, hv.y);
        const when = plantMin(now - hoverT) < 0.5 ? 'now' : `${fmtMin(plantMin(now - hoverT))} ago`;
        if (lane?.kind === 'index') setTip(tip, 'Plant quality index', (at(tape.pqi, av) * 100).toFixed(1), `Normal is ${(PQI_N * 100).toFixed(1)}.`, when);
        else if (lane?.kind === 'money') {
          const hit = at(tape.hit, av);
          setTip(tip, 'At risk', `SEK ${fmtSEK(at(tape.sek, av))}`, hit ? `${hit} machine${hit === 1 ? '' : 's'} off their normal.` : 'Every machine inside its normal.', when);
        } else if (lane?.kind === 'hall') {
          const h = HALL_BY_ID[lane.id as HallId];
          const off = at(tape.hallN[h.id], av);
          const total = stationsOf(h.id).length;
          setTip(tip, `Hall ${h.id} · ${h.name}`, `${off} of ${total}`, off ? 'machines off their normal. The lane follows the worst of them.' : 'machines off their normal.', when);
        } else if (lane?.kind === 'station') {
          const def = STATION_BY_ID[lane.id];
          const p = at(tape.dev[def.id], av);
          const m = at(tape.mdev[def.id], av);
          const health = `Machine health ${((def.health - m) * 100).toFixed(0)} %.`;
          if (def.machineOnly) setTip(tip, def.name, `${((def.health - m) * 100).toFixed(0)} %`, `Machine health. Normal is ${(def.health * 100).toFixed(0)} %.`, when);
          else setTip(tip, def.name, (def.baseline - p).toFixed(2), `Product confidence. Normal is ${def.baseline.toFixed(2)}. ${health}`, when);
        }
        tipOn = lane != null;
      }
      if (tipOn && hv) {
        tip.style.display = 'block';
        const tw = tip.offsetWidth;
        const th = tip.offsetHeight;
        tip.style.left = `${hv.x + 14 + tw > w ? Math.max(0, hv.x - 12 - tw) : hv.x + 14}px`;
        tip.style.top = `${hv.y + 18 + th > L.H ? hv.y - 10 - th : hv.y + 18}px`;
      } else tip.style.display = 'none';
      const over = hv ? laneAt(L, hv.y) : null;
      wrap.style.cursor = over && (over.kind === 'hall' || over.kind === 'station') && !mark ? 'pointer' : 'default';
      const hotKey = mark ? mark.key : null;
      if (hv && hotKey !== P.current.hot) P.current.setHot(hotKey);

      // ---- the two plant figures, at the moment the readings show
      const qi = at(tape.pqi, av) * 100;
      const below = PQI_N * 100 - qi;
      if (qiRef.current) qiRef.current.textContent = qi.toFixed(1);
      const dip = below > PQI_BAND * 100 + 0.1;
      if (qiSub.current) qiSub.current.textContent = dip ? `${below.toFixed(1)} below its normal` : 'inside its normal';
      qiBox.current?.classList.toggle('bad', dip);
      const sekAt = at(tape.sek, av);
      if (sekRef.current) sekRef.current.textContent = fmtSEK(sekAt);
      sekBox.current?.classList.toggle('bad', sekAt > 0);
      if (sekSub.current) {
        const hit = at(tape.hit, av);
        if (scrub) sekSub.current.textContent = hit ? `${hit} machine${hit === 1 ? '' : 's'} hit` : 'nothing at risk';
        else {
          const openNow = activeIncidents(s.incidents).map(({ sc, inc }) => ({ sc, states: stepStates(sc, inc, s.st, s.support) }));
          const reach = plantReach(s.st, openNow);
          sekSub.current.textContent = reach.hit || reach.exposed ? `${reach.hit} affected · ${reach.exposed} with suspect pumps · ${reach.halls} halls` : 'nothing at risk';
        }
      }
      return busy;
    };

    const frame = (ts: number) => {
      raf = 0;
      const s = useSim.getState();
      const dt = A.last ? Math.min(64, ts - A.last) : 16;
      A.last = ts;
      const k = still ? 1 : 1 - Math.exp(-dt / 95);
      let busy = false;
      let moved = false;
      const ease = (cur: number, tgt: number, eps: number) => {
        const d = tgt - cur;
        if (Math.abs(d) < eps) return tgt;
        busy = true;
        return cur + d * k;
      };

      if (A.play) {
        const p = A.play;
        const e = ts - p.t0;
        if (e < p.wait) A.playT = p.from;
        else if (e < p.wait + p.dur) A.playT = p.from + ((e - p.wait) / p.dur) * (p.to - p.from);
        else if (e < p.wait + p.dur + p.hold) A.playT = p.to;
        else {
          A.play = null;
          A.playT = null;
          P.current.onPlayed();
        }
        busy = true;
      }

      const { view, over } = P.current;
      const shape = SHAPE[view];
      const want = wantOpen(view, over, hallOnsets(s), A.playT ?? s.t);
      const pk = ease(A.pk, shape.pk, 0.3);
      const hh = ease(A.hh, shape.hh, 0.3);
      if (pk !== A.pk || hh !== A.hh) moved = true;
      A.pk = pk;
      A.hh = hh;
      for (const h of HALLS) {
        const o = ease(A.open[h.id], want[h.id], 0.008);
        if (o !== A.open[h.id]) moved = true;
        A.open[h.id] = o;
      }
      // the clock glides between ticks instead of stepping
      const glide = s.running && !still ? Math.min(1, (ts - A.tickAt) / (TICK * 1000)) : 1;
      A.span = ease(A.span, A.play ? A.play.span : fitSpan(s, story(s)), 0.25);
      const t1 = A.play ? A.play.to : tape.t - TICK * (1 - glide);
      // after a reset or a long pause the clock jumps rather than sweeping across the whole tape
      A.T1 = Math.abs(t1 - A.T1) > A.span ? t1 : ease(A.T1, t1, 0.004);
      if (glide < 1) busy = true;

      if (moved) {
        layRef.current = layout(A.pk, A.hh, A.open);
        setLay(layRef.current);
      }
      if (draw(k)) busy = true;
      if (busy) raf = requestAnimationFrame(frame);
      else A.last = 0;
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    api.current = {
      kick,
      play: (quick) => {
        const s = useSim.getState();
        const st0 = story(s);
        if (!st0) {
          P.current.onPlayed();
          return;
        }
        const oldest = tape.t - (tapeLen() - 1) * TICK;
        const to = Math.min(tape.t, Math.max(st0.last + 16, st0.start + 30));
        const from = Math.max(oldest, st0.start - Math.max(6, (to - st0.start) * 0.16));
        const dur = quick ? 2800 : Math.max(4500, Math.min(9000, ((to - from) / 8) * 1000));
        A.play = { t0: performance.now(), wait: quick ? 300 : 450, dur, hold: quick ? 500 : 1200, from, to, span: (to - from) * 1.03 };
        A.playT = from;
        if (quick) {
          // on arrival the view starts on the incident instead of zooming to it
          A.span = A.play.span;
          A.T1 = to;
        }
        kick();
      },
      stop: () => {
        if (!A.play) return;
        A.play = null;
        A.playT = null;
        kick();
      },
    };

    const offTape = onTape(() => {
      A.tickAt = performance.now();
      kick();
    });
    const ro = new ResizeObserver(kick);
    ro.observe(wrap);
    A.tickAt = performance.now() - TICK * 1000;
    if (P.current.playing) api.current.play(P.current.playing === 'arrival');
    draw(1);
    kick();
    return () => {
      offTape();
      ro.disconnect();
      cancelAnimationFrame(raf);
      api.current = null;
    };
  }, [A]);

  useEffect(() => {
    api.current?.kick();
  }, [props.view, props.over, props.hot, theme]);

  useEffect(() => {
    if (!props.playing) api.current?.stop();
    else if (!A.play) api.current?.play(props.playing === 'arrival');
  }, [props.playing]);

  const point = (e: React.PointerEvent) => {
    const r = wrapRef.current!.getBoundingClientRect();
    A.hover = { x: e.clientX - r.left, y: e.clientY - r.top };
    api.current?.kick();
  };
  const leave = () => {
    A.hover = null;
    if (P.current.hot) props.setHot(null);
    api.current?.kick();
  };
  const click = (e: React.MouseEvent) => {
    const r = wrapRef.current!.getBoundingClientRect();
    const lane = laneAt(layRef.current, e.clientY - r.top);
    if (lane?.kind === 'hall') toggleHall(lane.id as HallId);
    else if (lane?.kind === 'station') selectStation(lane.id);
  };
  const toggleHall = (id: HallId) => {
    const s = useSim.getState();
    const cur = wantOpen(props.view, props.over, hallOnsets(s), A.playT ?? s.t)[id] > 0;
    props.toggle(id, !cur);
  };

  return (
    <div className={`tl v-${props.view}`} style={{ height: lay.H }}>
      <div className="tl-labels">
        <span className="tl-tag" style={{ top: 5 }}>Plant</span>
        <div className="tl-fig" ref={qiBox} style={{ top: lay.index.y, height: lay.index.h }}>
          <span>Quality index</span>
          <b ref={qiRef} />
          <small ref={qiSub} />
        </div>
        <div className="tl-fig" ref={sekBox} style={{ top: lay.money.y, height: lay.money.h }}>
          <span>SEK at risk</span>
          <b ref={sekRef} />
          <small ref={sekSub} />
        </div>
        <span className="tl-tag" style={{ top: lay.tierY + 9 }}>Halls and their machines</span>
        {lay.halls.map((hl) => {
          const h = HALL_BY_ID[hl.id];
          const sum = hallSummary(hl.id, st);
          const off = hl.rows.filter((r) => offNormal(st[r.id])).length;
          const last = hl.rows[hl.rows.length - 1];
          return (
            <div key={hl.id}>
              <button
                className={`hl st-${sum.state} ${hl.open > 0.5 ? 'open' : ''}`}
                style={{ top: hl.y, height: hl.h }}
                onClick={() => toggleHall(hl.id)}
                aria-expanded={hl.open > 0.5}
                title={hl.open > 0.5 ? 'Close this hall' : 'Open this hall into its machines'}
              >
                <i className="car" />
                <b>{hl.id}</b>
                <span>{h.short}</span>
                {off > 0 && <em>{off}/{hl.rows.length}</em>}
              </button>
              {hl.open > 0.03 && <i className="hv" style={{ top: hl.y + hl.h, height: last.y + last.h - hl.y - hl.h }} />}
              {hl.open > 0.03 &&
                hl.rows.map((r) => {
                  const rt = st[r.id];
                  const state = rt.mstatus !== 'ok' && nodeState(rt) !== 'alert' ? 'warn' : nodeState(rt);
                  return (
                    <button
                      key={r.id}
                      className={`sl st-${state}`}
                      style={{ top: r.y, height: r.h, lineHeight: `${r.h}px`, opacity: Math.max(0, (hl.open - 0.6) / 0.4) }}
                      onClick={() => selectStation(r.id)}
                      tabIndex={hl.open > 0.5 ? 0 : -1}
                      title="Open this station"
                    >
                      <span>{STATION_BY_ID[r.id].name}</span>
                    </button>
                  );
                })}
            </div>
          );
        })}
      </div>
      <div className="tl-plot" ref={wrapRef} onPointerMove={point} onPointerDown={point} onPointerLeave={leave} onPointerCancel={leave} onClick={click}>
        <canvas ref={canvasRef} />
        <div className="tl-tip" ref={tipRef}>
          <div><b /><span className="mono" /></div>
          <p />
          <small className="mono" />
        </div>
      </div>
    </div>
  );
}

function setTip(tip: HTMLElement, name: string, value: string, note: string, when: string) {
  const [b, v] = tip.firstElementChild!.children;
  b.textContent = name;
  v.textContent = value;
  tip.children[1].textContent = note;
  tip.children[2].textContent = when;
}

function laneAt(L: Lay, y: number): { kind: 'index' | 'money' | 'hall' | 'station'; id: string } | null {
  if (y >= L.index.y && y < L.index.y + L.index.h) return { kind: 'index', id: '' };
  if (y >= L.money.y && y < L.money.y + L.money.h) return { kind: 'money', id: '' };
  for (const hl of L.halls) {
    if (y >= hl.y && y < hl.y + hl.h) return { kind: 'hall', id: hl.id };
    if (hl.open < 0.5) continue;
    for (const r of hl.rows) if (y >= r.y && y < r.y + r.h + GAP) return { kind: 'station', id: r.id };
  }
  return null;
}

// ---------------------------------------------------------------------------

const names = (ids: string[]) => {
  // machines by name, faults by case code (with a hyphen that does not break across lines)
  const list = ids.map((id) => STATION_BY_ID[id]?.name ?? SCENARIO_BY_ID[id].code.replace('-', '\u2011'));
  return list.length < 2 ? list.join() : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
};

/** Where a fault lands on machines another fault has also moved, one sentence per set of faults it meets. */
function meetLines(f: RankedFault) {
  const groups = new Map<string, { others: string[]; held: string[]; degrading: string[]; breached: string[] }>();
  for (const m of f.meets) {
    const others = [...m.others].sort((a, b) => SCENARIO_BY_ID[a].code.localeCompare(SCENARIO_BY_ID[b].code));
    const key = others.join();
    const g = groups.get(key) ?? { others, held: [], degrading: [], breached: [] };
    (!m.compound ? g.held : m.level === 2 ? g.breached : g.degrading).push(m.station);
    groups.set(key, g);
  }
  const out: { text: string; worse: boolean }[] = [];
  for (const g of groups.values()) {
    const who = names(g.others);
    const be = (ids: string[]) => `${names(ids)} ${ids.length > 1 ? 'are' : 'is'}`;
    if (g.breached.length) out.push({ worse: true, text: `${be(g.breached)} past ${g.breached.length > 1 ? 'their limits' : 'its limit'} only together with ${who}.` });
    if (g.degrading.length) out.push({ worse: true, text: `${be(g.degrading)} degrading only together with ${who}.` });
    if (g.held.length) out.push({ worse: false, text: `${be(g.held)} also held down by ${who}.` });
  }
  return out;
}

/** What became of each approval made from this page, by incident: where it was written, or why it was not. */
const audits: Record<string, string> = {};

/**
 * Approves every action of a fault from here. On Databricks they are written to the approvals table,
 * signed by whoever is signed in, as from the case file. Then the fix takes hold.
 */
async function approveFix(sc: Scenario) {
  const actions = sc.actions.map((a) => ({ label: a.label, owner: a.owner }));
  if (onDatabricks()) {
    try {
      const a = await approveRemote(sc.code, actions);
      audits[sc.id] = `${a.rows} rows written to ${a.table}, approved by ${a.by}`;
    } catch (err) {
      audits[sc.id] = `not written to Databricks: ${(err as Error).message}`;
    }
  } else {
    await new Promise((r) => setTimeout(r, 900));
    audits[sc.id] = 'offline demo: on the Databricks App each action is written to app.approvals, signed by the person approving';
  }
  useSim.getState().resolve(sc.id);
}

interface FixFirstProps {
  ranked: RankedFault[];
  incidents: Record<string, IncidentRT>;
  shown: string | null;
  pick: (id: string) => void;
  hot: string | null;
  setHot: (k: string | null) => void;
}

/** Every open fault, the one most worth fixing on top: what it saves, what the fix costs, what to do first. */
function FixFirst({ ranked, incidents, shown, pick, hot, setHot }: FixFirstProps) {
  const fixed = Object.values(incidents)
    .filter((i) => i.resolvedAt != null)
    .sort((a, b) => b.resolvedAt! - a.resolvedAt!)
    .map((i) => SCENARIO_BY_ID[i.id]);
  const moved = new Set(ranked.flatMap((f) => f.touches)).size;
  const total = ranked.reduce((a, f) => a + f.saves, 0);
  const kept = fixed.reduce((a, sc) => a + sc.impact.exposure, 0);
  const n = ranked.length;
  /** The fault whose approval is on its way. */
  const [sending, setSending] = useState<string | null>(null);
  const approve = (sc: Scenario) => {
    if (sending) return;
    setSending(sc.id);
    void approveFix(sc).finally(() => setSending(null));
  };
  return (
    <section className="rs fix">
      <header className="rs-h">
        <h2>{n ? 'Fix first' : fixed.length ? 'Nothing left to fix' : 'Nothing to fix'}</h2>
        {n > 0 && <small>ranked by SEK saved</small>}
      </header>
      <p className="rs-lead">
        {n === 0 ? (
          <>All {STATIONS.length} machines are inside their own normal{fixed.length ? ' or on their way back to it' : ''}.</>
        ) : moved === 0 ? (
          <>{n === 1 ? 'One fault is open' : `${n} faults are open`}. No machine has measurably drifted yet, so this is the cheapest moment to act.</>
        ) : n === 1 ? (
          <>
            <b>{moved} {moved === 1 ? 'machine has' : 'machines have'}</b> drifted, and {moved === 1 ? 'it traces' : 'they trace'} back to <b>one fault</b>. Fix it where it starts and {moved === 1 ? 'it clears' : 'they clear together'}.
          </>
        ) : (
          <>
            <b>{moved} machines</b> have drifted, and they trace back to <b>{n} faults</b> worth <b>SEK {fmtSEK(total)}</b> together. Start at the top.
          </>
        )}
      </p>
      {n > 0 && (
        <ol className="fx">
          {ranked.map((f, i) => {
            const { sc } = f;
            const first = sc.ladder[0];
            const act = sc.actions[0];
            const on = shown === sc.id;
            return (
              <li
                key={sc.id}
                className={`${on && n > 1 ? 'on' : ''} ${hot?.startsWith(`${sc.id}:`) ? 'hot' : ''}`}
                onClick={() => pick(sc.id)}
                onMouseEnter={() => setHot(`${sc.id}:`)}
                onMouseLeave={() => setHot(null)}
              >
                <i className="fx-n">{i + 1}</i>
                <div className="fx-m">
                  <div className="fx-top">
                    <button className="fx-name" onClick={() => pick(sc.id)} aria-pressed={on} title="Show this fault's prices and route below">
                      {sc.short}
                    </button>
                    <b><small>SEK</small> {fmtSEK(f.saves)}</b>
                  </div>
                  <div className="fx-sub">
                    <span><span className="mono">{sc.code}</span> · cause: {sc.steps[0].title}</span>
                    <span>contained by fixing it</span>
                  </div>
                  <div className="fx-bar" title={`SEK ${fmtSEK(f.atRisk)} of the SEK ${fmtSEK(f.saves)} is at risk right now`}>
                    <div style={{ width: `${Math.min(100, (f.atRisk / f.saves) * 100)}%` }} />
                  </div>
                  <div className="fx-sub">
                    <span>{f.atRisk >= 1 ? <><em>SEK {fmtSEK(f.atRisk)}</em> of it at risk now</> : 'none of it at risk yet'}</span>
                    <span title={`${first.action}: SEK ${first.per.toLocaleString('sv-SE')} × ${first.units.toLocaleString('sv-SE')} units`}>
                      fix costs SEK {fmtSEK(f.fixCost)} · {Math.round(f.saves / f.fixCost)}× back
                    </span>
                  </div>
                  <ul className="fx-why">
                    {f.touches.length > 0 && (
                      <li>
                        {f.meets.length === 0
                          ? `Fixing it clears ${f.touches.length === 1 ? 'the one machine' : `all ${f.touches.length} machines`} it has moved.`
                          : f.clears.length
                            ? `Fixing it clears ${f.clears.length} of the ${f.touches.length} machines it has moved.`
                            : `It has moved ${f.touches.length} ${f.touches.length === 1 ? 'machine' : 'machines'}, none of them alone.`}
                      </li>
                    )}
                    {meetLines(f).map((m, j) => (
                      <li key={j} className={m.worse ? 'worse' : ''}>{m.text}</li>
                    ))}
                  </ul>
                  <div className="fx-do">
                    <p>
                      <em>Do first</em>
                      {act.label}
                      <small>{act.owner} · {sc.actions.length - 1} more in the case</small>
                    </p>
                    <div className="fx-go">
                      <button
                        className={`btn sm ${i === 0 ? 'solid' : 'line'}`}
                        data-tour={i === 0 ? 'ripple-fix' : undefined}
                        disabled={sending != null}
                        title="Sends every action in the case. The lanes clear as the fix takes hold"
                        onClick={(e) => {
                          e.stopPropagation();
                          approve(sc);
                        }}
                      >
                        {sending === sc.id ? (onDatabricks() ? 'Writing to Databricks…' : 'Dispatching…') : `Approve ${sc.actions.length} actions`}
                      </button>
                      <button
                        className="btn sm line"
                        onClick={(e) => {
                          e.stopPropagation();
                          useUI.getState().investigate(sc.id);
                        }}
                      >
                        Open case
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {fixed.length > 0 && (
        <div className="fx-done">
          <h3>
            <span>Fixed today</span>
            <b><small>SEK</small> {fmtSEK(kept)} kept</b>
          </h3>
          <ul>
            {fixed.map((sc) => (
              <li key={sc.id}>
                <Icon name="check" size={12} />
                <span>
                  {sc.short} <span className="mono">{sc.code}</span>
                  {audits[sc.id] && <small>{sc.actions.length} actions approved here · {audits[sc.id]}</small>}
                </span>
                {fixed.length > 1 && <span className="mono">{fmtSEK(sc.impact.exposure)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function IncidentSide({ sc, states, hot, setHot }: { sc: Scenario; states: StepState[]; hot: string | null; setHot: (k: string | null) => void }) {
  const max = Math.max(...sc.ladder.map((r) => r.per));
  const first = sc.ladder[0];
  const last = sc.ladder[sc.ladder.length - 1];
  return (
    <>
      <section className="rs">
        <header className="rs-h">
          <h2>How far it got</h2>
          <span className="mono">{sc.code}</span>
        </header>
        <p className="rs-lead">Each stop, when the flaw reached it, and the data that shows it. Containment has to cover every suspect pump at every stop.</p>
        <ol className="hops">
          {sc.steps.map((step, i) => {
            const key = `${sc.id}:${i}`;
            const past = wentPast(sc, states, i);
            return (
              <li
                key={i}
                className={`cs-${stepClass(step, states[i], past)} ${hot === key ? 'hot' : ''}`}
                onClick={() => STATION_BY_ID[step.node] && selectStation(step.node)}
                onMouseEnter={() => setHot(key)}
                onMouseLeave={() => setHot(null)}
              >
                <i className="hn">{i + 1}</i>
                <div>
                  <div className="hp-top">
                    <b>{step.title}</b>
                    <span className="mono">{step.lag}</span>
                  </div>
                  <p>{step.what}</p>
                  <small>
                    <em className={isHit(states[i]) && !step.passed ? 'hit' : ''}>{stepLabel(step, states[i], past)}</em> · seen in {SOURCE[step.kind].replace(/^([A-Z])([a-z])/, (_, a: string, b: string) => a.toLowerCase() + b)} data{step.units ? ` · ${step.units} suspect units here` : ''}
                  </small>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
      <section className="rs">
        <header className="rs-h">
          <h2>The same flaw, {sc.ladder.length} prices</h2>
          <span className="mono">{sc.code}</span>
        </header>
        <p className="rs-lead">
          What it costs to stop <b>{sc.short.toLowerCase()}</b>, depending on how far it is allowed to travel.
        </p>
        <ol className="ladder">
          {sc.ladder.map((r, i) => {
            const frac = r.per / max;
            return (
              <li key={i} className={i === sc.ladder.length - 1 ? 'worst' : ''}>
                <div className="ld-top">
                  <b>{r.stage}</b>
                  <span className="mono">SEK {r.per.toLocaleString('sv-SE')}<small> / unit</small></span>
                </div>
                <div className="ld-bar"><div style={{ width: `max(3px, ${frac * 100}%)` }} /></div>
                <div className="ld-sub">
                  <span>{r.action}</span>
                  <span className="mono">{r.units.toLocaleString('sv-SE')} units · SEK {fmtSEK(r.per * r.units)}</span>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="rs-punch">
          <b>{Math.round(last.per / first.per)}×</b> between the first place it could be caught and the last.
        </p>
        <button className="btn solid" onClick={() => useUI.getState().investigate(sc.id)}>Open case {sc.code}</button>
      </section>

    </>
  );
}

function Blast() {
  const top = BLAST.slice(0, 7);
  const max = STATIONS.length - 1;
  return (
    <section className="rs">
      <header className="rs-h">
        <h2>Where a flaw would spread furthest</h2>
      </header>
      <p className="rs-lead">Stations ranked by how much of the plant sits downstream of them. The earlier a station is in the flow, the more it can contaminate.</p>
      <div className="blast">
        {top.map((b) => {
          const def = STATION_BY_ID[b.id];
          return (
            <button key={b.id} onClick={() => selectStation(b.id)}>
              <span className="bl-n">{def.name}<small>Hall {def.hall}</small></span>
              <span className="bl-bar"><i style={{ width: `${(b.stations / max) * 100}%` }} /></span>
              <span className="bl-v mono">{b.stations}<small> stations · {b.halls} halls</small></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

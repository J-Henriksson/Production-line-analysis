import { CELL, CHAIN_RECT, HALLS, PLANT_RECT, STATIONS, worldPos, type HallId } from '../data/plant';
import { useUI } from '../sim/ui';

export interface Cam {
  cx: number;
  cy: number;
  k: number; // screen px per world unit
}

type Rect = { x: number; y: number; w: number; h: number };

/** Zoom from which a machine's card carries its full sheet. Below it the card shows the headline figures only. */
const SHEET_K = 2.2;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

class CameraController {
  cam: Cam = { cx: PLANT_RECT.x + PLANT_RECT.w / 2, cy: PLANT_RECT.y + PLANT_RECT.h / 2, k: 0.5 };
  W = 1200;
  H = 800;
  host: HTMLElement | null = null;
  svg: SVGSVGElement | null = null;
  inset = 0; // px on the right covered by a drawer
  private raf = 0;
  private listeners = new Set<(c: Cam) => void>();
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean; id: number } | null = null;
  // fingers on the glass, and the pinch they form when there are two
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch: { d: number; k: number; wx: number; wy: number } | null = null;
  private lastDragAt = 0;
  private ro: ResizeObserver | null = null;
  private fitted = false;

  attach(host: HTMLElement, svg: SVGSVGElement) {
    this.host = host;
    this.svg = svg;
    this.ro = new ResizeObserver(() => {
      const r = host.getBoundingClientRect();
      const first = !this.fitted;
      this.W = Math.max(200, r.width);
      this.H = Math.max(200, r.height);
      if (first) {
        this.fitted = true;
        this.cam = this.fitRectCam(PLANT_RECT, this.edge, 0);
      }
      this.apply();
    });
    this.ro.observe(host);
    host.addEventListener('wheel', this.onWheel, { passive: false });
    host.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    return () => {
      this.ro?.disconnect();
      host.removeEventListener('wheel', this.onWheel);
      host.removeEventListener('pointerdown', this.onDown);
      window.removeEventListener('pointermove', this.onMove);
      window.removeEventListener('pointerup', this.onUp);
      window.removeEventListener('pointercancel', this.onUp);
    };
  }

  subscribe(fn: (c: Cam) => void) {
    this.listeners.add(fn);
    fn(this.cam);
    return () => {
      this.listeners.delete(fn);
    };
  }

  /** A phone-sized view: less margin, and fits that favour legibility over showing everything. */
  get narrow() {
    return this.W < 620;
  }

  private get edge() {
    return this.narrow ? 8 : 36;
  }

  get plantK() {
    return this.fitRectCam(PLANT_RECT, this.edge, 0).k;
  }

  /** Zoom relative to "whole plant fits": below 1 the supply chain appears, above it lines, then machines. */
  get ratio() {
    return this.cam.k / this.plantK;
  }

  /** Visibility (0..1) of each altitude's own detail at the current zoom. They cross-fade. */
  get bands() {
    const r = this.ratio;
    const k = this.cam.k;
    const pk = this.plantK;
    // Line and machine detail need room on screen, so they appear at a zoom relative to the whole-plant
    // view but never before stations are far enough apart to label (on a phone the plant view is tiny).
    const line = sstep(Math.max(0.5, pk * 1.5), Math.max(0.68, pk * 2.1), k);
    return {
      chain: 1 - sstep(0.76, 0.96, r), // suppliers and customers beyond the fence
      plant: sstep(0.6, 0.8, r) * (1 - line), // hall-level summaries
      line, // station names and equipment
      // each machine's card (picture, product, machine): all there by the time one hall fills the view
      cards: sstep(Math.max(0.72, pk * 2.1), Math.max(0.85, pk * 2.45), k),
      machine: sstep(Math.max(1.85, pk * 4.4), Math.max(2.4, pk * 5.6), k), // camera, product, components
    };
  }

  /** 0 = plant abstraction, 1 = floor detail */
  get lod() {
    return this.bands.line;
  }

  viewBox() {
    const { cx, cy, k } = this.cam;
    const w = this.W / k;
    const h = this.H / k;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  apply() {
    if (!this.svg || !this.host) return;
    const vb = this.viewBox();
    this.svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    const b = this.bands;
    const lod = b.line;
    const st = this.host.style;
    st.setProperty('--lod', lod.toFixed(3));
    st.setProperty('--ilod', (1 - lod).toFixed(3));
    st.setProperty('--l0', b.chain.toFixed(3));
    st.setProperty('--nl0', (1 - b.chain).toFixed(3));
    st.setProperty('--l1', b.plant.toFixed(3));
    st.setProperty('--l2', b.cards.toFixed(3));
    st.setProperty('--nl2', (1 - b.cards).toFixed(3));
    st.setProperty('--l3', b.machine.toFixed(3));
    st.setProperty('--nl3', (1 - b.machine).toFixed(3));
    const k = this.cam.k;
    st.setProperty('--k', k.toFixed(3));
    // --ik turns a group into screen pixels; --ms keeps station markers between 6 and 15 px
    st.setProperty('--ik', (1 / k).toFixed(4));
    // machine sheets: type grows with the sheet, from 1x to 1.7x
    st.setProperty('--mk', (Math.max(1, Math.min(1.7, k / 2.2)) / k).toFixed(4));
    // machine cards in a hall overview: type that grows with the card, from 0.8x to 1.6x
    st.setProperty('--ck', (Math.max(0.8, Math.min(1.6, k)) / k).toFixed(4));
    st.setProperty('--ms', (Math.max(Math.min(6, 34 * k), Math.min(15, 13 * k * 0.42)) / (13 * k)).toFixed(3));
    const level = b.machine > 0.5 ? 'machine' : lod > 0.5 ? 'floor' : b.chain > 0.5 ? 'chain' : 'plant';
    const cl = this.svg.classList;
    cl.toggle('tight', k < 0.5); // halls too narrow for their full names
    cl.toggle('small', this.narrow && k < 0.34); // a phone showing the whole plant: marks only, no captions
    cl.toggle('is-floor', lod > 0.5);
    cl.toggle('is-plant', lod <= 0.5);
    cl.toggle('is-machine', level === 'machine');
    cl.toggle('is-chain', level === 'chain');
    const cards = b.cards > 0.02;
    cl.toggle('has-cards', cards);
    for (const fn of this.listeners) fn(this.cam);

    // what is under the centre of the view: the hall at line level, the machine at machine level
    let focus: HallId | null = null;
    let station: string | null = null;
    if (level === 'floor' || level === 'machine') {
      const c = this.visibleCenter();
      let best = Infinity;
      for (const h of HALLS) {
        const dx = Math.max(h.x - c.x, 0, c.x - (h.x + h.w));
        const dy = Math.max(h.y - c.y, 0, c.y - (h.y + h.h));
        const d = Math.hypot(dx, dy);
        if (d < best) {
          best = d;
          focus = h.id;
        }
      }
      if (best > 220) focus = null;
      if (level === 'machine') {
        let bd = Infinity;
        for (const s of STATIONS) {
          const p = worldPos(s.id);
          const d = Math.hypot(p.x - c.x, p.y - c.y);
          if (d < bd) {
            bd = d;
            station = s.id;
          }
        }
        if (bd > CELL.w) station = null;
      }
    }
    // a card has room for the full sheet once it is about 340 px wide
    useUI.getState().setLevel(level, focus, station, cards, k >= SHEET_K);
  }

  visibleCenter() {
    const { cx, cy, k } = this.cam;
    return { x: cx - this.inset / (2 * k), y: cy };
  }

  fitRectCam(r: Rect, pad = 40, inset = this.inset): Cam {
    const availW = Math.max(100, this.W - inset - pad * 2);
    const availH = Math.max(100, this.H - pad * 2);
    const k = Math.min(availW / r.w, availH / r.h);
    return { cx: r.x + r.w / 2 + inset / (2 * k), cy: r.y + r.h / 2, k };
  }

  flyTo(target: Cam, dur = 950) {
    cancelAnimationFrame(this.raf);
    const from = { ...this.cam };
    const t0 = performance.now();
    const lk0 = Math.log(from.k);
    const lk1 = Math.log(target.k);
    // gentle zoom-out mid-flight when travelling far (van Wijk-lite)
    const dist = Math.hypot(target.cx - from.cx, target.cy - from.cy) * Math.min(from.k, target.k);
    const bump = Math.min(0.55, dist / Math.max(this.W, this.H) * 0.5);
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = ease(p);
      const lk = lk0 + (lk1 - lk0) * e - bump * Math.sin(Math.PI * p);
      this.cam = {
        cx: from.cx + (target.cx - from.cx) * e,
        cy: from.cy + (target.cy - from.cy) * e,
        k: Math.exp(lk),
      };
      this.apply();
      if (p < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  fitChain(dur?: number) {
    this.flyTo(this.fitRectCam(CHAIN_RECT, 30), dur);
  }

  /** Bring one machine and the room around it to fill most of the view. */
  fitStation(id: string, dur?: number) {
    const p = worldPos(id);
    // on a phone the machine's sheet takes the full width so its type stays readable
    const m = this.narrow ? { x: 1, y: 1, pad: 6 } : { x: 14, y: 12, pad: 70 };
    this.flyTo(this.fitRectCam({ x: p.x - CELL.w / 2 - m.x, y: p.y - CELL.h / 2 - m.y, w: CELL.w + m.x * 2, h: CELL.h + m.y * 2 }, m.pad), dur);
  }

  fitPlant(dur?: number) {
    this.flyTo(this.fitRectCam(PLANT_RECT, this.edge), dur);
  }

  fitHall(id: HallId, dur?: number) {
    const h = HALLS.find((x) => x.id === id)!;
    if (this.narrow) {
      // a whole hall does not fit a phone at a size where its stations can be named: show its start and let the person pan
      const fit = this.fitRectCam({ x: h.x, y: h.y, w: h.w, h: h.h }, 8);
      const k = Math.max(fit.k, 0.7);
      this.flyTo({ cx: fit.k >= 0.7 ? fit.cx : h.x + this.W / (2 * k) - 8 / k, cy: h.y + Math.min(h.h / 2, this.H / (2 * k) - 8 / k), k }, dur);
      return;
    }
    this.flyTo(this.fitRectCam({ x: h.x - 110, y: h.y - 70, w: h.w + 220, h: h.h + 120 }, 24), dur);
  }

  focusPoint(x: number, y: number, minK?: number, dur?: number) {
    const hallK = (() => {
      const h = HALLS[0];
      return this.fitRectCam({ x: 0, y: 0, w: h.w + 80, h: h.h + 100 }, 30, 0).k;
    })();
    const k = Math.max(this.cam.k, minK ?? hallK * 1.05);
    this.flyTo({ cx: x + this.inset / (2 * k), cy: y, k }, dur);
  }

  zoomBy(f: number) {
    const k = this.clampK(this.cam.k * f);
    this.flyTo({ ...this.cam, k }, 380);
  }

  setInset(px: number) {
    this.inset = px;
  }

  wasDrag() {
    return performance.now() - this.lastDragAt < 120;
  }

  screenToWorld(px: number, py: number) {
    const { cx, cy, k } = this.cam;
    return { x: cx + (px - this.W / 2) / k, y: cy + (py - this.H / 2) / k };
  }

  private clampK(k: number) {
    const pk = this.plantK;
    return Math.max(pk * 0.52, Math.min(Math.max(pk * 14, 3.4), k));
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    cancelAnimationFrame(this.raf);
    const rect = this.host!.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    const f = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0016));
    const w = this.screenToWorld(px, py);
    const k = this.clampK(this.cam.k * f);
    this.cam = { cx: w.x - (px - this.W / 2) / k, cy: w.y - (py - this.H / 2) / k, k };
    this.apply();
  };

  private mid(a: { x: number; y: number }, b: { x: number; y: number }) {
    const rect = this.host!.getBoundingClientRect();
    return { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top };
  }

  private onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.target as Element;
    if (el.closest('.map-ui')) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) {
      // second finger down: pinch around the point between them
      const [a, b] = [...this.pointers.values()];
      const m = this.mid(a, b);
      const w = this.screenToWorld(m.x, m.y);
      cancelAnimationFrame(this.raf);
      this.pinch = { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), k: this.cam.k, wx: w.x, wy: w.y };
      this.drag = null;
      return;
    }
    this.drag = { x: e.clientX, y: e.clientY, cx: this.cam.cx, cy: this.cam.cy, moved: false, id: e.pointerId };
  };

  private onMove = (e: PointerEvent) => {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const m = this.mid(a, b);
      const k = this.clampK((this.pinch.k * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.d);
      this.cam = { cx: this.pinch.wx - (m.x - this.W / 2) / k, cy: this.pinch.wy - (m.y - this.H / 2) / k, k };
      this.lastDragAt = performance.now();
      this.apply();
      return;
    }
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) {
      d.moved = true;
      cancelAnimationFrame(this.raf);
      this.svg?.classList.add('dragging');
    }
    this.cam = { ...this.cam, cx: d.cx - dx / this.cam.k, cy: d.cy - dy / this.cam.k };
    this.apply();
  };

  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) {
        // one finger left: carry on as a pan from where it is now
        this.pinch = null;
        this.lastDragAt = performance.now();
        const rest = [...this.pointers.entries()][0];
        this.drag = rest ? { x: rest[1].x, y: rest[1].y, cx: this.cam.cx, cy: this.cam.cy, moved: true, id: rest[0] } : null;
      }
      return;
    }
    if (this.drag?.moved) this.lastDragAt = performance.now();
    this.drag = null;
    this.svg?.classList.remove('dragging');
  };
}

export const camera = new CameraController();

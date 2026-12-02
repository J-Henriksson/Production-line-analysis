import { CELL, CHAIN_RECT, HALLS, PLANT_RECT, STATIONS, worldPos, type HallId } from '../data/plant';
import { useUI } from '../sim/ui';

export interface Cam {
  cx: number;
  cy: number;
  k: number; // screen px per world unit
}

type Rect = { x: number; y: number; w: number; h: number };

/**
 * How a group of the drawing follows the zoom. The drawing itself is never scaled as a whole: its
 * root stays at one screen pixel per unit, so nothing with lettering in it ever changes scale.
 *   world   drawn in plant units: scaled by the zoom
 *   label   drawn in screen pixels at a plant position: only moved
 *   sheet   a machine's full sheet: moved, and its type grows with the sheet, from 1x to 1.7x
 *   card    a machine's card in a hall overview: moved, type from 0.8x to 1.6x
 *   marker  a station's mark: moved, and kept between 6 and 15 px
 */
export type Placing = 'world' | 'label' | 'sheet' | 'card' | 'marker';

/**
 * What a group fades with. Four altitudes, one drawing: supply chain, plant, line, machine, each
 * cross-fading into the next as the zoom passes it.
 *   plant    captions that belong to the whole-plant view
 *   line     what is lettered at line level and gone at machine level
 *   label    station names, which stand in until each machine carries its card
 *   nochain  everything inside the fence, gone at supply-chain level
 *   chain    suppliers and customers beyond the fence
 *   cards    a card on every machine
 *   fine     the 5 m grid
 *   equip    equipment footprints: faint from afar, full at line level
 */
export type Fade = 'plant' | 'line' | 'label' | 'nochain' | 'chain' | 'cards' | 'fine' | 'equip';
const FADES: Fade[] = ['plant', 'line', 'label', 'nochain', 'chain', 'cards', 'fine', 'equip'];
const perFade = <T,>(make: (kind: Fade) => T) => Object.fromEntries(FADES.map((k) => [k, make(k)])) as Record<Fade, T>;
interface Placed {
  el: SVGElement;
  x: number;
  y: number;
  kind: Placing;
}

/** Zoom from which a machine's card carries its full sheet. Below it the card shows the headline figures only. */
const SHEET_K = 2.2;
/** As far out as the map goes, against "whole plant fits". */
const FAR = 0.52;
/** The middle of the drawing at that distance: the suppliers and customers on the left, the plant on the right. */
const HOME = { x: 520, y: 800 };
/** The zoom below which the names of the suppliers, one under the other, run into each other. */
const CLEAR_K = 0.22;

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
  private placed = new Set<Placed>();
  private ikScopes = new Set<SVGElement>();
  private fadeEls = perFade(() => new Set<SVGElement>());
  private fadeAt = perFade(() => ''); // the opacity each kind was last written with
  private putK = NaN; // the zoom the placed groups were last written for
  private queued = 0; // a frame in which the view will be applied
  // the scales of the moment, as the placed groups take them
  private sWorld = 'scale(1)';
  private sSheet = 1;
  private sCard = 1;
  private sMark = 1;

  attach(host: HTMLElement, svg: SVGSVGElement) {
    this.host = host;
    this.svg = svg;
    this.fadeAt = perFade(() => '');
    this.putK = NaN;
    this.ro = new ResizeObserver(() => {
      const r = host.getBoundingClientRect();
      // Behind another page the map has no size. It keeps the one it had, so a view asked for from
      // that page (a machine picked on Ripple, the plant at the end of a walk) fits when the map is back.
      if (!r.width || !r.height) return;
      const first = !this.fitted;
      this.W = Math.max(200, r.width);
      this.H = Math.max(200, r.height);
      if (first) {
        this.fitted = true;
        this.cam = this.home();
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
      cancelAnimationFrame(this.queued);
      this.queued = 0;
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

  /**
   * Put a group of the drawing where the zoom has it, and keep it there as the view moves.
   * Returns what takes it off the list again, so it can be handed to React as a ref.
   */
  place(el: SVGElement, x: number, y: number, kind: Placing) {
    const p: Placed = { el, x, y, kind };
    this.placed.add(p);
    if (Number.isNaN(this.putK)) this.tune();
    this.put(p, this.cam.k);
    return () => {
      this.placed.delete(p);
    };
  }

  /** Ref for a group drawn in plant units. */
  world = (el: SVGElement | null) => (el ? this.place(el, 0, 0, 'world') : undefined);

  /** Ref for a group whose stylesheet needs the zoom itself (--ik, screen pixels per plant unit, inverted). */
  ikScope = (el: SVGElement | null) => {
    if (!el) return undefined;
    this.ikScopes.add(el);
    el.style.setProperty('--ik', (1 / this.cam.k).toFixed(3));
    return () => {
      this.ikScopes.delete(el);
    };
  };

  private tune() {
    const k = this.cam.k;
    this.sWorld = `scale(${k})`;
    this.sSheet = +Math.max(1, Math.min(1.7, k / 2.2)).toFixed(3);
    this.sCard = +Math.max(0.8, Math.min(1.6, k)).toFixed(3);
    this.sMark = +(Math.max(Math.min(6, 34 * k), Math.min(15, 13 * k * 0.42)) / 13).toFixed(4);
  }

  private put(p: Placed, k: number) {
    if (p.kind === 'world') {
      p.el.style.transform = this.sWorld;
      return;
    }
    const at = `translate(${(p.x * k).toFixed(2)}px,${(p.y * k).toFixed(2)}px)`;
    p.el.style.transform = p.kind === 'label' ? at : `${at} scale(${p.kind === 'sheet' ? this.sSheet : p.kind === 'card' ? this.sCard : this.sMark})`;
  }

  /** Refs, one per kind, for a group that fades with the altitude. */
  fades = perFade((kind) => (el: SVGElement | null) => {
    if (!el) return undefined;
    this.fadeEls[kind].add(el);
    el.style.opacity = this.fadeAt[kind] || this.opacities()[kind];
    return () => {
      this.fadeEls[kind].delete(el);
    };
  });

  private opacities(): Record<Fade, string> {
    const b = this.bands;
    const lod = b.line;
    const fenced = 1 - b.chain;
    const f = (v: number) => v.toFixed(2);
    return {
      plant: f((1 - lod) * fenced),
      line: f(lod * (1 - b.machine)),
      label: f(lod * (1 - b.cards)),
      nochain: f(fenced),
      chain: f(b.chain),
      cards: f(b.cards),
      fine: f(lod * 0.45),
      equip: f((0.5 + lod * 0.5) * fenced),
    };
  }

  /** Apply the view in the next frame. Wheels and pointers report many times a frame; the drawing moves once. */
  private schedule() {
    if (this.queued) return;
    this.queued = requestAnimationFrame(() => {
      this.queued = 0;
      this.apply();
    });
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

  /**
   * Where the page opens: the whole picture, the supply chain and the plant, as far out as the map
   * goes. In a small window that distance sets the suppliers' names on top of each other, so it
   * comes in to where they clear, as far as the chain still fits. A phone opens on the plant.
   */
  private home(): Cam {
    if (this.narrow) return this.fitRectCam(PLANT_RECT, this.edge, 0);
    const k = Math.max(this.plantK * FAR, Math.min(CLEAR_K, this.fitRectCam(CHAIN_RECT, 30, 0).k));
    return { cx: HOME.x, cy: HOME.y, k };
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
    const k = this.cam.k;
    // The root only ever slides: one unit of it is one screen pixel at every zoom. Scaling it would
    // have the browser set every piece of lettering in the drawing again, on every frame of a zoom.
    this.svg.setAttribute('viewBox', `${(vb.x * k).toFixed(2)} ${(vb.y * k).toFixed(2)} ${this.W} ${this.H}`);
    if (k !== this.putK) {
      this.putK = k;
      this.tune();
      for (const p of this.placed) this.put(p, k);
      const ik = (1 / k).toFixed(3);
      for (const el of this.ikScopes) el.style.setProperty('--ik', ik);
    }
    const b = this.bands;
    const lod = b.line;
    // what fades with the altitude: written to those groups alone, and only while a fade is under way
    const o = this.opacities();
    for (const kind of FADES) {
      if (o[kind] === this.fadeAt[kind]) continue;
      this.fadeAt[kind] = o[kind];
      for (const el of this.fadeEls[kind]) el.style.opacity = o[kind];
    }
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
    // station names are lettered from line level until each machine's card has taken their place
    useUI.getState().setLevel(level, focus, station, cards, k >= SHEET_K, lod > 0.005 && b.cards < 0.995);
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
      const p = dur > 0 ? Math.min(1, Math.max(0, (now - t0) / dur)) : 1;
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
    return Math.max(pk * FAR, Math.min(Math.max(pk * 14, 3.4), k));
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
    this.schedule();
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
      this.schedule();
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
    this.schedule();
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

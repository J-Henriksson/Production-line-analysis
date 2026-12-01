// The report, laid out once as a list of plain drawing instructions per page.
// The Report page shows the list as SVG and the PDF writer draws the same list,
// so what is on screen and what lands in the file cannot drift apart.
//
// A person can write over the wording before the report goes out (see edits.ts). The layout takes
// those changes in, and says where on its page each passage that can be written over ended up,
// so the Report page can let it be clicked.

import { HALLS, HALL_BY_ID, STATION_BY_ID } from '../data/plant';
import { STEP_LABEL, isHit, type StepState } from '../sim/ripple';
import { fmtSEK } from '../sim/money';
import { PQI_BAND } from '../sim/tape';
import type { ReportData, ReportIncident } from './data';
import { UNEDITED, type Edits } from './edits';

/** A4, in points. Every coordinate below is in points too. */
export const PAGE = { w: 595.28, h: 841.89 };

export type Font = 'sans' | 'semi' | 'bold' | 'mono' | 'monob';
export const FACE: Record<Font, { family: string; weight: number }> = {
  sans: { family: "'Archivo Variable', Archivo, sans-serif", weight: 400 },
  semi: { family: "'Archivo Variable', Archivo, sans-serif", weight: 600 },
  bold: { family: "'Archivo Variable', Archivo, sans-serif", weight: 700 },
  mono: { family: "'IBM Plex Mono', monospace", weight: 400 },
  monob: { family: "'IBM Plex Mono', monospace", weight: 600 },
};

export type Prim =
  | { k: 'text'; x: number; y: number; s: string; size: number; font: Font; color: string; align?: 'right' | 'center'; track?: number }
  | { k: 'rect'; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; lw?: number }
  | { k: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; lw: number; dash?: [number, number] }
  | { k: 'poly'; pts: number[]; fill?: string; stroke?: string; lw?: number }
  | { k: 'dot'; x: number; y: number; r: number; fill?: string; stroke?: string; lw?: number };

/** A passage a person can write over, or a place where they can add a remark of their own: where it is on its page, and what it says. */
export interface Field {
  key: string;
  /** What to call it in a list of changes. */
  label: string;
  page: number; // from 0
  x: number;
  y: number;
  w: number;
  h: number;
  /** What it says now, and what the reading alone would say. */
  text: string;
  base: string;
  edited: boolean;
  /** Written against a reading that said something else. */
  stale: boolean;
  /** The reader's own words, with their line breaks. `empty` while none are written: nothing is printed, and the box is only where one would go. */
  remark: boolean;
  empty: boolean;
}

export interface ReportSection {
  id: string;
  title: string;
  page: number;
  pages: number;
  /** Can be left out of the report, and has been. */
  optional: boolean;
  off: boolean;
}

export interface ReportDoc {
  pages: Prim[][];
  sections: ReportSection[];
  fields: Field[];
  /** Passages written by hand, remarks included. */
  edited: number;
  file: string;
  title: string;
}

// Paper is always light, whatever theme the app is in.
const C = {
  ink: '#15191c',
  ink2: '#474f54',
  ink3: '#7c8488',
  rule: '#c3c8c2',
  rule2: '#e0e3de',
  wash: '#f3f4f1',
  band: '#e6e8e3',
  red: '#c8201a',
  redTint: '#f1c4c0',
  redWash: '#fbeceb',
  amber: '#985a00',
  green: '#0b7a4f',
  white: '#ffffff',
};

const M = 44; // left and right margin
const W = PAGE.w - M * 2;
const R = PAGE.w - M;
const BOTTOM = PAGE.h - 58; // nothing but the footer below this

// ---------------------------------------------------------------------------
// Text: what the embedded fonts can draw, and how wide it comes out
// ---------------------------------------------------------------------------

/** What the embedded fonts can draw: Latin, Latin Extended, and general punctuation. */
const drawable = (c: number) =>
  c <= 0x24f || (c >= 0x1e00 && c <= 0x1eff) || (c >= 0x2000 && c <= 0x206f) || c === 0x20ac || c === 0x2122 || c === 0x2191 || c === 0x2193 || c === 0x2212 || c === 0x2215;

/** Swap the characters the PDF's fonts lack for ones they have. */
export function clean(s: string) {
  const t = s
    .replace(/[\u00a0\u202f\u2009]/g, ' ')
    .replace(/\s*→\s*/g, ' › ')
    .replace(/≈/g, '~')
    .replace(/χ/g, 'chi')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=');
  let out = '';
  for (const ch of t) {
    if (drawable(ch.codePointAt(0)!)) out += ch;
    else {
      // an accented letter from another script keeps its base letter; anything else becomes a question mark
      const base = ch.normalize('NFD')[0];
      out += drawable(base.codePointAt(0)!) ? base : '?';
    }
  }
  return out;
}

let ctx: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
function width(s: string, size: number, font: Font, track = 0) {
  const key = `${font}|${s}`;
  let w = widths.get(key);
  if (w == null) {
    ctx ??= document.createElement('canvas').getContext('2d')!;
    ctx.font = `${FACE[font].weight} 100px ${FACE[font].family}`;
    // the PDF sets text without kerning, so measure it that way
    if ('fontKerning' in ctx) ctx.fontKerning = 'none';
    w = ctx.measureText(s).width / 100;
    widths.set(key, w);
  }
  return w * size + track * s.length;
}
/** Widths are cached per font; call this if the fonts were not ready the first time. */
export const forgetWidths = () => widths.clear();

function wrap(text: string, w: number, size: number, font: Font) {
  const out: string[] = [];
  let line = '';
  for (const word of clean(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && width(next, size, font) > w * 0.985) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

function fit(text: string, w: number, size: number, font: Font) {
  let s = clean(text);
  if (width(s, size, font) <= w) return s;
  while (s.length > 1 && width(`${s}…`, size, font) > w) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n: number) => String(n).padStart(2, '0');
const day = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const hm = (ms: number) => {
  const d = new Date(ms);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
const hms = (ms: number) => `${hm(ms)}:${p2(new Date(ms).getSeconds())}`;
const num = (n: number) => clean(Math.round(n).toLocaleString('sv-SE'));
const sekText = (n: number) => clean(fmtSEK(n));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const STATE_COLOR: Record<StepState, string> = {
  cause: C.ink, breach: C.red, degrading: C.red, drift: C.red, exposed: C.amber, pending: C.ink3, cleared: C.green,
};

// ---------------------------------------------------------------------------
// The composer: a cursor moving down the page, starting a new one when it must
// ---------------------------------------------------------------------------

class Composer {
  pages: Prim[][] = [];
  p: Prim[] = [];
  y = 0;
  fields: Field[] = [];
  private running = '';

  constructor(private ed: Edits) {}

  /** A passage as it stands: what was written over it, or else what the reading says. */
  say(key: string, base: string) {
    const e = this.ed.edits[key];
    return e ? e.text.replace(/\s+/g, ' ').trim() : base;
  }
  /**
   * Draw a passage a person can write over. `draw` is given the wording as it stands, and the box
   * round whatever text it puts on the page is where that passage can be clicked. `room` widens
   * the box to the space the passage has, so a short one is as easy to hit as a long one.
   */
  field<T>(key: string, label: string, base: string, draw: (s: string) => T, room = 0): T {
    const e = this.ed.edits[key];
    const text = this.say(key, base);
    const page = this.p;
    const from = page.length;
    const out = draw(text);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = this.p === page ? from : 0; i < this.p.length; i++) {
      const t = this.p[i];
      if (t.k !== 'text') continue;
      const tw = width(t.s, t.size, t.font, t.track);
      const tx = t.align === 'right' ? t.x - tw : t.align === 'center' ? t.x - tw / 2 : t.x;
      x0 = Math.min(x0, tx);
      x1 = Math.max(x1, tx + tw);
      y0 = Math.min(y0, t.y - t.size * 0.86);
      y1 = Math.max(y1, t.y + t.size * 0.3);
    }
    if (x1 > x0) {
      this.fields.push({ key, label, page: this.pages.length - 1, x: x0, y: y0, w: Math.max(x1 - x0, room), h: y1 - y0, text, base, edited: !!e, stale: !!e && e.base.trim() !== base.trim(), remark: false, empty: false });
    }
    return out;
  }
  /**
   * A remark of the reader's own, at the cursor. Returns the height it took. While none is
   * written nothing is printed and the height is 0: the page only keeps the place, in the middle
   * of the `gap` above the cursor.
   */
  remark(key: string, label: string, gap: number) {
    const text = (this.ed.edits[key]?.text ?? '').trim();
    const at = { key, label, x: M, w: W, base: '', stale: false, remark: true };
    if (!text) {
      this.fields.push({ ...at, page: this.pages.length - 1, y: this.y - gap / 2, h: 0, text: '', edited: false, empty: true });
      return 0;
    }
    const paras = text.split(/\n+/).map((s) => wrap(s, W - 24, 9.5, 'sans')).filter((l) => l.length);
    const h = 21 + paras.reduce((a, l) => a + l.length * 13.5, 0) + (paras.length - 1) * 5 + 8;
    this.need(h + gap);
    const top = this.y;
    this.rect(M, top, W, h, C.wash);
    this.rect(M, top, 2, h, C.ink);
    this.label('Remark', M + 12, top + 13, C.ink);
    this.t('written by hand', R - 12, top + 13, 7.5, 'sans', C.ink3, { align: 'right' });
    let y = top + 21;
    for (const lines of paras) {
      lines.forEach((l, i) => this.t(l, M + 12, y + 9.5 * 0.82 + i * 13.5, 9.5, 'sans', C.ink));
      y += lines.length * 13.5 + 5;
    }
    this.fields.push({ ...at, page: this.pages.length - 1, y: top, h, text, edited: true, empty: false });
    this.y = top + h;
    return h;
  }

  /** Start a new page. Every page after the first carries a running head. */
  page(running: string) {
    this.p = [];
    this.pages.push(this.p);
    this.running = running;
    if (this.pages.length === 1) return;
    this.mark(M, 36, 0.8);
    this.t('Inspektor', M + 15, 39.4, 9, 'bold', C.ink);
    this.t('Shift quality report', M + 62, 39.4, 8.5, 'sans', C.ink3);
    this.t(clean(running), R, 39.4, 8.5, 'semi', C.ink2, { align: 'right' });
    this.line(M, 48, R, 48, C.ink, 0.6);
    this.y = 68;
  }
  /** Make sure `h` points fit below the cursor. Returns true if that took a new page. */
  need(h: number) {
    if (this.y + h <= BOTTOM) return false;
    this.page(this.running);
    return true;
  }

  t(s: string, x: number, y: number, size: number, font: Font, color: string, o: { align?: 'right' | 'center'; track?: number } = {}) {
    this.p.push({ k: 'text', x, y, s, size, font, color, ...o });
  }
  rect(x: number, y: number, w: number, h: number, fill?: string, stroke?: string, lw?: number) {
    this.p.push({ k: 'rect', x, y, w, h, fill, stroke, lw });
  }
  line(x1: number, y1: number, x2: number, y2: number, color: string, lw: number, dash?: [number, number]) {
    this.p.push({ k: 'line', x1, y1, x2, y2, color, lw, dash });
  }
  poly(pts: number[], fill?: string, stroke?: string, lw?: number) {
    if (pts.length >= 4) this.p.push({ k: 'poly', pts, fill, stroke, lw });
  }
  dot(x: number, y: number, r: number, fill?: string, stroke?: string, lw?: number) {
    this.p.push({ k: 'dot', x, y, r, fill, stroke, lw });
  }
  /** The mark: a ring with one small flaw on it. */
  mark(x: number, cy: number, k = 1) {
    this.dot(x + 6 * k, cy, 5.2 * k, undefined, C.ink, 1.5 * k);
    this.dot(x + 9.8 * k, cy - 3.9 * k, 2 * k, C.red, C.white, 0.8 * k);
  }

  /** A small capital heading. Right-aligned ones are placed by their measured width, so the spacing holds. */
  label(s: string, x: number, y: number, color = C.ink3, right = false) {
    const text = s.toUpperCase();
    this.t(text, right ? x - width(text, 7, 'bold', 0.75) : x, y, 7, 'bold', color, { track: 0.75 });
  }
  /** A section heading at the cursor, with a rule under it. Leaves the cursor below the rule. */
  section(s: string, note = '') {
    this.label(s, M, this.y + 6, C.ink);
    if (note) this.t(clean(note), R, this.y + 6, 7.5, 'sans', C.ink3, { align: 'right' });
    this.line(M, this.y + 11, R, this.y + 11, C.ink, 0.6);
    this.y += 11;
  }
  /** Wrapped text with its top at `top`. Returns the height it took. */
  para(s: string, x: number, top: number, w: number, size: number, lead: number, font: Font, color: string, max = 99) {
    const lines = wrap(s, w, size, font);
    if (lines.length > max) {
      lines.length = max;
      lines[max - 1] = fit(`${lines[max - 1]} …`, w, size, font);
    }
    lines.forEach((l, i) => this.t(l, x, top + size * 0.82 + i * lead, size, font, color));
    return lines.length * lead - (lead - size);
  }
  /** A numbered stop: filled when the flaw has landed there, outlined when it has not. */
  stop(n: number, x: number, cy: number, state: StepState, s = 10) {
    const col = STATE_COLOR[state];
    const solid = state !== 'pending' && state !== 'exposed';
    if (solid) this.rect(x - s / 2, cy - s / 2, s, s, col);
    else this.rect(x - s / 2 + 0.3, cy - s / 2 + 0.3, s - 0.6, s - 0.6, C.white, col, 0.6);
    this.t(String(n), x, cy + s * 0.25, s * 0.68, 'monob', solid ? C.white : col, { align: 'center' });
  }

  footers(d: ReportData, edited: number) {
    const total = this.pages.length;
    this.pages.forEach((p, i) => {
      this.p = p;
      this.line(M, PAGE.h - 44, R, PAGE.h - 44, C.rule, 0.5);
      this.t(clean(`${d.org.company} · ${d.org.site} · ${d.no} · ${day(d.at)}, ${hm(d.at)}`), M, PAGE.h - 32, 7.5, 'sans', C.ink3);
      this.t(`Demonstration data from a simulated plant.${edited ? ` ${plural(edited, 'passage')} written by hand; the figures are as measured.` : ''}`, M, PAGE.h - 22.5, 7, 'sans', C.ink3);
      this.t(`Page ${i + 1} of ${total}`, R, PAGE.h - 32, 7.5, 'semi', C.ink2, { align: 'right' });
    });
  }
}

interface Col {
  h: string;
  w: number;
  right?: boolean;
  pad?: number; // space before a left-aligned column that follows a right-aligned one
}
/** Column headings for a table at the cursor. Returns the left edge of each column. */
function heads(c: Composer, cols: Col[]) {
  const xs: number[] = [];
  let x = M;
  for (const col of cols) {
    xs.push(x);
    c.t(col.h, col.right ? x + col.w - 4 : x + (col.pad ?? 0), c.y + 9.5, 7.5, 'sans', C.ink3, col.right ? { align: 'right' } : {});
    x += col.w;
  }
  c.line(M, c.y + 14, R, c.y + 14, C.rule, 0.6);
  c.y += 14;
  return xs;
}

// ---------------------------------------------------------------------------
// Page 1: the shift at a glance
// ---------------------------------------------------------------------------

function headline(d: ReportData) {
  const open = d.incidents.filter((i) => i.open);
  const closed = d.incidents.filter((i) => !i.open);
  const out: string[] = [];
  if (!open.length) out.push(`Nothing is travelling. All ${d.machineCount} machines are inside their own normal and no money is at risk.`);
  else {
    const reach = `${plural(d.hit, 'machine')} in ${plural(d.hallsHit, 'hall')}`;
    if (open.length === 1) {
      const { sc } = open[0];
      out.push(`One flaw is travelling. ${sc.short} (${sc.code}) started at ${STATION_BY_ID[sc.origin].name} in Hall ${sc.hall} and has reached ${reach}.`);
    } else out.push(`${open.length} flaws are travelling. Together they have reached ${reach}.`);
    out.push(d.exposure > d.risk * 1.02 ? `SEK ${sekText(d.risk)} is at risk now, and SEK ${sekText(d.exposure)} if nothing is done.` : `SEK ${sekText(d.risk)} is at risk.`);
  }
  if (closed.length) out.push(`${plural(closed.length, 'incident')} closed this shift after approval, which kept SEK ${sekText(d.avoided)} from being lost.`);
  return out.join(' ');
}

function summary(c: Composer, d: ReportData, pageOf: (id: string) => string) {
  c.page('');
  // masthead
  c.mark(M, 40, 1.15);
  c.t('Inspektor', M + 19, 44.6, 13, 'bold', C.ink);
  c.label('Quality report', R, 38.5, C.ink2, true);
  c.t(d.no, R, 49.5, 8, 'mono', C.ink3, { align: 'right' });
  c.line(M, 58, R, 58, C.ink, 1);

  c.field('title', 'Title', 'Shift quality report', (s) => c.t(fit(s, W, 25, 'bold'), M, 92, 25, 'bold', C.ink));
  c.field('subtitle', 'Plant and shift', `${d.org.company} · ${d.org.site} · Shift B`, (s) => c.t(fit(s, W - 130, 9.5, 'sans'), M, 109, 9.5, 'sans', C.ink2));
  c.t(`${day(d.at)} · ${hms(d.at)}`, R, 109, 8.5, 'mono', C.ink2, { align: 'right' });

  // the one paragraph a manager reads
  const open = d.incidents.some((i) => i.open);
  const top = 124;
  const h = c.field('summary', 'Summary', headline(d), (s) => c.para(s, M + 11, top, W - 11, 11.5, 16, 'sans', C.ink), W - 11);
  c.rect(M, top - 1, 2, h + 3, open ? C.red : C.ink);
  c.y = top + h + 20;
  if (c.remark('remark.summary', 'Remark on the shift', 20)) c.y += 20;

  // four figures
  const below = (d.qiNormal - d.qi) * 100;
  const figs = [
    { v: (d.qi * 100).toFixed(1), l: 'Plant quality index', n: below > PQI_BAND * 100 + 0.1 ? `${below.toFixed(1)} below its normal of ${(d.qiNormal * 100).toFixed(1)}` : `inside its normal of ${(d.qiNormal * 100).toFixed(1)}`, c: below > PQI_BAND * 100 + 0.1 ? C.red : C.ink },
    { v: sekText(d.risk), l: 'SEK at risk now', n: d.risk ? (d.exposure > d.risk * 1.02 ? `${sekText(d.exposure)} if nothing is done` : 'the full exposure') : 'nothing is travelling', c: d.risk ? C.red : C.ink },
    { v: sekText(d.savedYear), l: 'SEK saved by quality control', n: `this year · ${sekText(d.savedToday)} of it today`, c: C.green },
    { v: sekText(d.lost), l: 'SEK lost today', n: 'scrap, rework and slow running', c: C.ink },
  ];
  const fw = (W - 14 * 3) / 4;
  figs.forEach((f, i) => {
    const x = M + i * (fw + 14);
    c.line(x, c.y, x + fw, c.y, C.ink, 0.75);
    c.t(f.v, x, c.y + 26, 21, 'semi', f.c);
    c.t(f.l, x, c.y + 39.5, 8.5, 'semi', C.ink);
    c.t(fit(f.n, fw, 7.5, 'sans'), x, c.y + 50, 7.5, 'sans', C.ink3);
  });
  c.y += 62;
  const small = [
    ['First-pass yield', `${d.fpy.toFixed(1)} %`],
    [`OEE, ${d.machineCount} machines`, `${(d.oee * 100).toFixed(1)} %`],
    ['Machine health', `${(d.health * 100).toFixed(1)} %`],
    ['Units today', num(d.units)],
    ['Machines hit', String(d.hit)],
    ['Exposed downstream', String(d.exposed)],
  ];
  const sw = W / small.length;
  c.line(M, c.y, R, c.y, C.rule, 0.5);
  small.forEach(([l, v], i) => {
    c.t(l, M + i * sw, c.y + 11.5, 7.5, 'sans', C.ink3);
    c.t(v, M + i * sw, c.y + 24, 10.5, 'semi', C.ink);
  });
  c.y += 24 + 18;

  c.need(212); // a long remark above can push the chart to the next page
  timeline(c, d);
  c.y += 17;
  hallTable(c, d);
  c.y += 17;

  // incidents, each pointing at its own page. With many open at once the rows drop to one line so the list stays on this page.
  const tight = d.incidents.length > 3;
  const rh = tight ? 17 : 27;
  c.need(12 + Math.max(1, d.incidents.length) * rh);
  c.section('Incidents', d.incidents.length ? 'each has its own page' : '');
  if (!d.incidents.length) {
    c.t('No incidents this shift.', M, c.y + 15, 9.5, 'sans', C.ink2);
    c.y += 22;
  }
  for (const it of d.incidents) {
    c.need(rh);
    const col = it.open ? C.red : C.ink3;
    // an incident whose page is left out is still listed, without a page to point at
    const page = pageOf(it.sc.id);
    const where = `${it.open ? 'Open' : 'Closed'}${page ? ` · ${page}` : ''}`;
    const id = `inc.${it.sc.id}`;
    const conf = ` · ${Math.round(it.sc.rootCause.confidence * 100)} % confidence`;
    c.t(it.sc.code, M, c.y + 12, 8.5, 'monob', col);
    if (tight) {
      c.field(`${id}.title`, `${it.sc.code} · Title`, it.sc.title, (s) => c.t(fit(s, W - 62 - 160, 9, 'semi'), M + 62, c.y + 12, 9, 'semi', C.ink));
      c.t(`SEK ${sekText(it.sc.impact.exposure)}`, R - 78, c.y + 12, 9, 'semi', col, { align: 'right' });
      c.t(where, R, c.y + 12, 8, 'sans', C.ink3, { align: 'right' });
    } else {
      c.field(`${id}.title`, `${it.sc.code} · Title`, it.sc.title, (s) => c.t(fit(s, W - 62 - 96, 9.5, 'semi'), M + 62, c.y + 12, 9.5, 'semi', C.ink));
      c.field(`${id}.cause.title`, `${it.sc.code} · Root cause`, it.sc.rootCause.title, (s) => c.t(fit(`${s}${conf}`, W - 62 - 96, 8, 'sans'), M + 62, c.y + 22, 8, 'sans', C.ink2));
      c.t(`SEK ${sekText(it.sc.impact.exposure)}`, R, c.y + 12, 9.5, 'semi', col, { align: 'right' });
      c.t(where, R, c.y + 22, 8, 'sans', C.ink3, { align: 'right' });
    }
    c.line(M, c.y + rh, R, c.y + rh, C.rule2, 0.5);
    c.y += rh;
  }
}

/** Plant, then halls, on one clock: the Ripple page in print. */
function timeline(c: Composer, d: ReportData) {
  const ch = d.chart;
  c.section(`The last ${Math.round(ch.minutes)} minutes`, ch.stops.length ? 'numbers are the stops on the incident page' : 'plant, then each hall, on one clock');
  const gl = 78; // lane names
  const gr = 44; // readings
  const x0 = M + gl;
  const x1 = R - gr;
  const pw = x1 - x0;
  const n = ch.pqi.length;
  const X = (i: number) => x0 + (i / (n - 1)) * pw;
  const from = ch.pqi.findIndex((v) => !Number.isNaN(v));
  const LH = 35;
  const top = c.y + 18;
  const iy = top;
  const my = iy + LH + 5;
  const hy = my + LH + 9;
  const HH = 10;
  const HG = 2.5;
  const end = hy + HALLS.length * (HH + HG) - HG;

  c.rect(x0, iy, pw, LH, C.wash);
  c.rect(x0, my, pw, LH, C.wash);
  HALLS.forEach((_, i) => c.rect(x0, hy + i * (HH + HG), pw, HH, C.wash));

  // stops along the top, each with a leader down to the lane it landed in
  let free = -1e9;
  for (const s of ch.stops) {
    const x = x0 + s.x * pw;
    const bx = Math.max(x, free);
    free = bx + 11.5;
    const hi = s.hall ? HALLS.findIndex((h) => h.id === s.hall) : -1;
    const yTo = hi >= 0 ? hy + hi * (HH + HG) + HH / 2 : my + LH;
    c.line(x, top - 3, x, yTo, C.ink3, 0.4, [1.5, 1.5]);
    if (bx !== x) c.line(bx, top - 6, x, top - 3, C.ink3, 0.4);
    if (hi >= 0) c.dot(x, yTo, 1.5, C.ink);
    c.stop(s.n, bx, top - 10, s.state, 9);
  }

  if (from >= 0) {
    // quality index: a band for its normal, red where it has dropped out of it
    let lo = Infinity;
    for (const v of ch.pqi) if (v < lo) lo = v;
    lo = Math.min(d.qiNormal - 0.016, lo - 0.004);
    const hi = d.qiNormal + 0.008;
    const Y = (v: number) => iy + 4 + ((hi - v) / (hi - lo)) * (LH - 8);
    const yb = Y(d.qiNormal - PQI_BAND);
    c.rect(x0, Y(d.qiNormal + PQI_BAND), pw, yb - Y(d.qiNormal + PQI_BAND), C.band);
    const dip: number[] = [X(from), yb];
    const idx: number[] = [];
    for (let i = from; i < n; i++) {
      dip.push(X(i), Math.max(yb, Y(ch.pqi[i])));
      idx.push(X(i), Y(ch.pqi[i]));
    }
    dip.push(X(n - 1), yb);
    c.poly(dip, C.redTint);
    c.line(x0, yb, x1, yb, C.ink3, 0.4, [1.5, 1.5]);
    c.poly(idx, undefined, C.ink, 0.9);
    const now = ch.pqi[n - 1];
    const dipNow = (d.qiNormal - now) * 100 > PQI_BAND * 100 + 0.1;
    c.dot(x1, Y(now), 1.7, dipNow ? C.red : C.ink);
    c.t((now * 100).toFixed(1), x1 + 6, Math.min(iy + LH - 1, Math.max(iy + 7, Y(now) + 2.8)), 8, 'monob', dipNow ? C.red : C.ink);

    // money at risk
    let mx = 0;
    for (const v of ch.sek) if (v > mx) mx = v;
    const cap = Math.max(d.exposure, mx, 200_000) * 1.12;
    const y0 = my + LH;
    const YM = (v: number) => y0 - (v / cap) * (LH - 7);
    const area: number[] = [X(from), y0];
    let edge: number[] = [];
    for (let i = from; i < n; i++) {
      const v = ch.sek[i];
      area.push(X(i), v > 0 ? YM(v) : y0);
      if (v > 0) {
        if (!edge.length && i > from) edge.push(X(i - 1), y0);
        edge.push(X(i), YM(v));
      } else if (edge.length) {
        edge.push(X(i), y0);
        c.poly(edge, undefined, C.red, 0.9);
        edge = [];
      }
    }
    area.push(X(n - 1), y0);
    c.poly(area, C.redTint);
    c.poly(edge, undefined, C.red, 0.9);
    if (d.exposure > 0) {
      c.line(x0, YM(d.exposure), x1, YM(d.exposure), C.ink3, 0.4, [1.5, 1.5]);
      c.t(`${sekText(d.exposure)} if left`, x0 + 4, YM(d.exposure) + 8.5, 7, 'sans', C.ink3);
    }
    const sekNow = ch.sek[n - 1];
    if (sekNow > 0) c.dot(x1, YM(sekNow), 1.7, C.red);
    c.t(sekText(sekNow), x1 + 6, sekNow > 0 ? Math.max(my + 7, YM(sekNow) + 2.8) : y0 - 1, 8, 'monob', sekNow > 0 ? C.red : C.ink3);

    // one lane per hall: flat until a flaw lands, then as high as its worst machine
    HALLS.forEach((h, k) => {
      const ser = ch.halls[h.id];
      const base = hy + k * (HH + HG) + HH;
      let run: number[] = [];
      const flush = (i: number) => {
        if (!run.length) return;
        const fill = [run[0], base, ...run, X(i), base];
        c.poly(fill, C.redTint);
        c.poly(run, undefined, C.red, 0.8);
        run = [];
      };
      for (let i = from; i < n; i++) {
        if (ser[i] > 0) run.push(X(i), base - 1 - ser[i] * (HH - 2));
        else flush(i - 1);
      }
      flush(n - 1);
    });
  }

  // lane names and readings
  c.t('Quality index', M, iy + LH / 2 + 3, 8, 'semi', C.ink);
  c.t('SEK at risk', M, my + LH / 2 + 3, 8, 'semi', C.ink);
  for (const [k, h] of d.halls.entries()) {
    const by = hy + k * (HH + HG) + HH - 2.4;
    const col = h.state === 'alert' || h.state === 'warn' ? C.red : h.state === 'risk' ? C.amber : C.ink;
    c.t(h.id, M, by, 7.5, 'bold', col);
    c.t(h.short, M + 11, by, 7.5, 'sans', h.off ? col : C.ink2);
    c.t(h.off ? `${h.off} of ${h.machines}` : h.qi != null ? h.qi.toFixed(2) : `${(h.health * 100).toFixed(0)} %`, x1 + 6, by, 7, h.off ? 'monob' : 'mono', h.off ? C.red : C.ink3);
  }

  // the clock
  const steps = [1, 2, 5, 10, 15, 30, 60, 120];
  const perMin = pw / ch.minutes;
  const step = steps.find((m) => m * perMin >= 46) ?? 240;
  c.line(x1, top - 3, x1, end + 3, C.ink, 0.6);
  for (let m = step; x1 - m * perMin > x0 + 10; m += step) {
    const x = x1 - m * perMin;
    c.line(x, end + 1, x, end + 3.5, C.rule, 0.5);
    c.t(m < 60 ? `−${m} min` : `−${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`, x, end + 11, 6.5, 'mono', C.ink3, { align: 'center' });
  }
  c.t('now', x1, end + 11, 6.5, 'monob', C.ink, { align: 'center' });
  c.y = end + 13;
}

function hallTable(c: Composer, d: ReportData) {
  c.need(30 + d.halls.length * 15);
  c.section('Halls', 'quality index is the mean camera confidence in the hall');
  const cols: Col[] = [
    { h: 'Hall', w: 126 }, { h: 'Lead', w: 68 }, { h: 'Machines', w: 42, right: true }, { h: 'Off normal', w: 46, right: true },
    { h: 'Quality', w: 42, right: true }, { h: 'Health', w: 44, right: true }, { h: 'OEE', w: 44, right: true }, { h: 'Lost, SEK', w: 46, right: true },
    { h: 'State', w: W - 458, pad: 8 },
  ];
  const xs = heads(c, cols);
  const rx = (i: number) => xs[i] + cols[i].w - 4;
  for (const h of d.halls) {
    const y = c.y + 10.5;
    const tone = h.state === 'alert' || h.state === 'warn' ? C.red : h.state === 'risk' ? C.amber : C.ink3;
    c.t(h.id, xs[0], y, 8.5, 'bold', C.ink);
    c.t(fit(h.name, cols[0].w - 18, 8.5, 'sans'), xs[0] + 13, y, 8.5, 'sans', C.ink);
    c.t(fit(h.lead, cols[1].w - 4, 8, 'sans'), xs[1], y, 8, 'sans', C.ink2);
    c.t(String(h.machines), rx(2), y, 8, 'mono', C.ink2, { align: 'right' });
    c.t(String(h.off), rx(3), y, 8, h.off ? 'monob' : 'mono', h.off ? C.red : C.ink3, { align: 'right' });
    c.t(h.qi != null ? h.qi.toFixed(3) : '–', rx(4), y, 8, 'mono', C.ink, { align: 'right' });
    c.t(`${(h.health * 100).toFixed(1)} %`, rx(5), y, 8, 'mono', C.ink, { align: 'right' });
    c.t(`${(h.oee * 100).toFixed(1)} %`, rx(6), y, 8, 'mono', C.ink, { align: 'right' });
    c.t(sekText(h.lost), rx(7), y, 8, 'mono', C.ink, { align: 'right' });
    c.t(h.state === 'alert' ? 'Breach' : h.state === 'warn' ? 'Degrading' : h.state === 'risk' ? 'Exposed' : 'Normal', xs[8] + 8, y, 8, h.state === 'ok' ? 'sans' : 'semi', tone);
    c.line(M, c.y + 15, R, c.y + 15, C.rule2, 0.5);
    c.y += 15;
  }
}

// ---------------------------------------------------------------------------
// One incident
// ---------------------------------------------------------------------------

function incident(c: Composer, d: ReportData, it: ReportIncident) {
  const { sc } = it;
  c.page(`${sc.code} · ${sc.short}`);
  const tone = it.open ? C.red : C.green;
  c.label(`Incident ${sc.code}`, M, c.y + 6, tone);
  c.label(it.open ? 'Open' : 'Closed', R, c.y + 6, tone, true);
  c.y += 14;
  const id = `inc.${sc.id}`;
  c.y += c.field(`${id}.title`, `${sc.code} · Title`, sc.title, (s) => c.para(s, M, c.y, W, 17, 21, 'bold', C.ink), W) + 8;
  const origin = STATION_BY_ID[sc.origin];
  const status = it.open ? 'Waiting for a person to approve the actions.' : `Closed ${hm(it.closedAt!)}, after the actions were approved.`;
  c.y += c.field(`${id}.status`, `${sc.code} · Opened and status`, `Opened ${hm(it.openedAt)} at ${origin.name}, Hall ${sc.hall} ${HALL_BY_ID[sc.hall].name}. ${status}`, (s) => c.para(s, M, c.y, W, 9, 12.5, 'sans', C.ink2), W) + 16;

  // root cause
  c.section(`Root cause · ${Math.round(sc.rootCause.confidence * 100)} % confidence`);
  c.y += 9;
  c.y += c.field(`${id}.cause.title`, `${sc.code} · Root cause`, sc.rootCause.title, (s) => c.para(s, M, c.y, W, 11.5, 15, 'semi', C.ink), W) + 5;
  c.y += c.field(`${id}.cause.summary`, `${sc.code} · Root cause, in full`, sc.rootCause.summary, (s) => c.para(s, M, c.y, W, 9.5, 13.5, 'sans', C.ink), W) + 14;
  if (c.remark(`remark.${id}`, `Remark on ${sc.code}`, 14)) c.y += 14;

  // what is at stake
  const figs = [
    { v: num(sc.impact.wip), l: 'Units still in the plant', c: C.ink },
    { v: num(sc.impact.field), l: 'Units already shipped', c: sc.impact.field ? C.red : C.ink },
    { v: sekText(sc.impact.exposure), l: `SEK exposure, ${sc.impact.window}`, c: C.ink },
    it.open ? { v: sekText(it.atRisk), l: 'SEK at risk right now', c: C.red } : { v: sekText(sc.impact.exposure), l: 'SEK kept from being lost', c: C.green },
  ];
  const fw = (W - 14 * 3) / 4;
  figs.forEach((f, i) => {
    const x = M + i * (fw + 14);
    c.line(x, c.y, x + fw, c.y, C.ink, 0.75);
    c.t(f.v, x, c.y + 22, 17, 'semi', f.c);
    c.t(f.l, x, c.y + 34, 8, 'sans', C.ink2);
  });
  c.y += 34 + 20;

  // the route
  {
    const cols: Col[] = [{ h: '', w: 18 }, { h: 'Where', w: 122 }, { h: 'What the flaw does there', w: W - 18 - 122 - 54 - 62 - 44 }, { h: 'After', w: 54 }, { h: 'State', w: 62 }, { h: 'Units', w: 44, right: true }];
    c.need(30 + 26 * 2);
    c.section('How it travels', 'units are the suspect units sitting at that stop');
    let xs = heads(c, cols);
    sc.steps.forEach((step, i) => {
      const what = wrap(c.say(`${id}.step.${i}.what`, step.what), cols[2].w - 10, 8.5, 'sans');
      const h = Math.max(1, what.length) * 11.5 + 8;
      if (c.need(h + 2)) xs = heads(c, cols);
      const y = c.y + 11.5;
      const state = it.states[i];
      c.stop(i + 1, xs[0] + 5, c.y + 8.6, state, 10);
      c.field(`${id}.step.${i}.title`, `${sc.code} · Stop ${i + 1}`, step.title, (s) => c.t(fit(s, cols[1].w - 8, 8.5, 'semi'), xs[1], y, 8.5, 'semi', state === 'pending' ? C.ink2 : C.ink), cols[1].w - 8);
      c.field(`${id}.step.${i}.what`, `${sc.code} · Stop ${i + 1}, what the flaw does`, step.what, () => what.forEach((l, k) => c.t(l, xs[2], y + k * 11.5, 8.5, 'sans', C.ink)), cols[2].w - 10);
      c.t(clean(step.lag), xs[3], y, 8, 'mono', C.ink2);
      c.t(step.cause ? 'Cause' : STEP_LABEL[state], xs[4], y, 8, isHit(state) || state === 'exposed' || state === 'cleared' ? 'semi' : 'sans', STATE_COLOR[state]);
      c.t(step.units ? num(step.units) : '–', xs[5] + cols[5].w - 4, y, 8, 'mono', step.units ? C.ink : C.ink3, { align: 'right' });
      c.line(M, c.y + h, R, c.y + h, C.rule2, 0.5);
      c.y += h;
    });
    c.y += 20;
  }

  // the price of waiting
  {
    const rows = sc.ladder;
    const cols: Col[] = [{ h: 'Stopped at', w: 100 }, { h: 'By', w: W - 100 - 58 - 44 - 58 - 70 }, { h: 'SEK per unit', w: 58, right: true }, { h: 'Units', w: 44, right: true }, { h: 'SEK in all', w: 58, right: true }, { h: '', w: 70 }];
    const acts = rows.map((r, i) => wrap(c.say(`${id}.price.${i}.action`, r.action), cols[1].w - 8, 8.5, 'sans'));
    c.need(30 + acts.reduce((a, l) => a + l.length * 11 + 6, 0) + 34);
    c.section(`The same flaw, ${rows.length} prices`, 'what it costs to stop it, depending on how far it gets');
    const xs = heads(c, cols);
    const max = Math.max(...rows.map((r) => r.per));
    rows.forEach((r, i) => {
      const worst = i === rows.length - 1;
      const h = acts[i].length * 11 + 6;
      const y = c.y + 11;
      c.field(`${id}.price.${i}.stage`, `${sc.code} · Price ${i + 1}, where it is stopped`, r.stage, (s) => c.t(fit(s, cols[0].w - 6, 8.5, 'semi'), xs[0], y, 8.5, 'semi', C.ink), cols[0].w - 6);
      c.field(`${id}.price.${i}.action`, `${sc.code} · Price ${i + 1}, how`, r.action, () => acts[i].forEach((l, k) => c.t(l, xs[1], y + k * 11, 8.5, 'sans', C.ink2)), cols[1].w - 8);
      c.t(num(r.per), xs[2] + cols[2].w - 4, y, 8, 'monob', worst ? C.red : C.ink, { align: 'right' });
      c.t(num(r.units), xs[3] + cols[3].w - 4, y, 8, 'mono', C.ink2, { align: 'right' });
      c.t(sekText(r.per * r.units), xs[4] + cols[4].w - 4, y, 8, 'mono', C.ink2, { align: 'right' });
      c.rect(xs[5] + 8, c.y + 5.5, cols[5].w - 8, 5, C.wash);
      c.rect(xs[5] + 8, c.y + 5.5, Math.max(1.5, (r.per / max) * (cols[5].w - 8)), 5, worst ? C.red : C.ink);
      c.line(M, c.y + h, R, c.y + h, C.rule2, 0.5);
      c.y += h;
    });
    const times = `${Math.round(rows[rows.length - 1].per / rows[0].per)}×`;
    c.t(times, M, c.y + 22, 17, 'semi', C.red);
    c.t('between the first place it could be caught and the last.', M + width(times, 17, 'semi') + 7, c.y + 22, 9, 'sans', C.ink2);
    c.y += 22 + 22;
  }

  // suspects beside the evidence
  {
    const lw = 214;
    const ex = M + lw + 22;
    const ew = R - ex;
    const ev = sc.evidence.map((e, i) => ({ e, i, lines: wrap(c.say(`${id}.evidence.${i}`, e.text), ew, 8.5, 'sans') }));
    const lh = sc.suspects.length * 31;
    const rh = ev.reduce((a, x) => a + x.lines.length * 11.5 + 24, 0);
    c.need(18 + Math.max(lh, rh));
    const y0 = c.y;
    c.label('Suspects, ranked', M, y0 + 6, C.ink);
    c.line(M, y0 + 11, M + lw, y0 + 11, C.ink, 0.6);
    c.label('Evidence', ex, y0 + 6, C.ink);
    c.t('every claim names its table', R, y0 + 6, 7.5, 'sans', C.ink3, { align: 'right' });
    c.line(ex, y0 + 11, R, y0 + 11, C.ink, 0.6);
    let y = y0 + 11;
    sc.suspects.forEach((s, i) => {
      c.field(`${id}.suspect.${i}.label`, `${sc.code} · Suspect ${i + 1}`, s.label, (t) => c.t(fit(t, lw - 34, 8.5, i ? 'sans' : 'semi'), M, y + 11.5, 8.5, i ? 'sans' : 'semi', C.ink), lw - 34);
      c.t(`${Math.round(s.p * 100)} %`, M + lw, y + 11.5, 8, 'monob', i ? C.ink2 : C.red, { align: 'right' });
      c.field(`${id}.suspect.${i}.detail`, `${sc.code} · Suspect ${i + 1}, detail`, s.detail, (t) => c.t(fit(t, lw, 7.5, 'sans'), M, y + 21.5, 7.5, 'sans', C.ink3), lw);
      c.rect(M, y + 26, lw, 2.5, C.wash);
      c.rect(M, y + 26, Math.max(1.5, s.p * lw), 2.5, i ? C.ink3 : C.red);
      y += 31;
    });
    y = y0 + 11;
    for (const { e, i, lines } of ev) {
      const ly = y;
      c.t(fit(e.source, ew - 50, 7, 'mono'), ex, y + 10.5, 7, 'mono', C.ink3);
      if (e.stat) c.t(clean(e.stat), R, y + 10.5, 8, 'monob', C.red, { align: 'right' });
      c.field(`${id}.evidence.${i}`, `${sc.code} · Evidence ${i + 1}`, e.text, () => lines.forEach((l, k) => c.t(l, ex, ly + 21.5 + k * 11.5, 8.5, 'sans', C.ink)), ew);
      y += lines.length * 11.5 + 24;
      c.line(ex, y - 5, R, y - 5, C.rule2, 0.5);
    }
    c.y = y0 + 11 + Math.max(lh, rh) + 14;
  }

  // what to do, and who signed
  {
    c.need(30 + sc.actions.length * 22 + 62);
    c.section('Recommended actions', 'nothing is sent until a person approves it');
    sc.actions.forEach((a, i) => {
      const y = c.y + 14;
      c.rect(M + 0.4, c.y + 7, 7.5, 7.5, it.inc.approved ? C.ink : C.white, C.ink, 0.7);
      if (it.inc.approved) c.poly([M + 2, c.y + 10.9, M + 3.7, c.y + 12.6, M + 6.4, c.y + 8.9], undefined, C.white, 0.9);
      const label = fit(c.say(`${id}.action.${i}.label`, a.label), W - 16 - 96, 8.5, 'semi');
      c.field(`${id}.action.${i}.label`, `${sc.code} · Action ${i + 1}`, a.label, () => c.t(label, M + 14, y, 8.5, 'semi', C.ink));
      c.field(`${id}.action.${i}.detail`, `${sc.code} · Action ${i + 1}, detail`, a.detail, (s) => c.t(fit(s, W - 16 - 100 - width(label, 8.5, 'semi') - 10, 8, 'sans'), M + 14 + width(label, 8.5, 'semi') + 8, y, 8, 'sans', C.ink3));
      c.field(`${id}.action.${i}.owner`, `${sc.code} · Action ${i + 1}, owner`, a.owner, (s) => c.t(fit(s, 92, 8, 'sans'), R, y, 8, 'sans', C.ink2, { align: 'right' }));
      c.line(M, c.y + 22, R, c.y + 22, C.rule2, 0.5);
      c.y += 22;
    });
    c.y += 12;
    if (it.inc.approved) {
      c.rect(M, c.y, W, 30, C.wash);
      c.rect(M, c.y, 2, 30, C.green);
      c.t(`Approved in Inspektor at ${hm(it.closedAt ?? d.at)}`, M + 12, c.y + 13, 9, 'semi', C.green);
      c.t(clean(`${sc.actions.length} actions dispatched · audit A-77${sc.code.slice(-2)} · signed by the quality lead`), M + 12, c.y + 23.5, 8, 'sans', C.ink2);
      c.y += 30;
    } else {
      c.rect(M, c.y, W, 44, C.wash);
      c.rect(M, c.y, 2, 44, C.red);
      c.t('Not yet approved', M + 12, c.y + 13, 9, 'semi', C.ink);
      c.t('Approved by', M + 12, c.y + 34, 8, 'sans', C.ink2);
      c.line(M + 62, c.y + 35, M + 250, c.y + 35, C.ink, 0.5);
      c.t('Date and time', M + 268, c.y + 34, 8, 'sans', C.ink2);
      c.line(M + 326, c.y + 35, R - 12, c.y + 35, C.ink, 0.5);
      c.y += 44;
    }
  }
}

// ---------------------------------------------------------------------------
// Last section: machines, events, sources
// ---------------------------------------------------------------------------

const KIND = { critical: 'Alert', warning: 'Warning', prediction: 'Prediction', resolved: 'Recovered', info: 'Note' } as const;
const SOURCES = [
  ['Line cameras', 'vision.inference_events', 'Product confidence per station, for every clip'],
  ['Machine telemetry', 'iot.machine_telemetry', 'Machine health and the reading of each component'],
  ['MES', 'mes.test_results', 'Test outcomes per unit, and which machine built it'],
  ['ERP', 'erp.supplier_lots', 'Lots, suppliers and incoming inspection'],
  ['Customer support', 'crm.support_cases', 'Cases matched to serial numbers and lots'],
];

function appendix(c: Composer, d: ReportData) {
  c.page('Machines, events and sources');
  c.t('Machines, events and sources', M, c.y + 14, 17, 'bold', C.ink);
  c.y += 32;

  {
    c.section('Machines to watch', d.machines.length ? 'worst first' : '');
    if (!d.machines.length && !d.exposedNames.length) {
      c.t(`No machine needs attention. All ${d.machineCount} are inside their own normal.`, M, c.y + 15, 9.5, 'sans', C.ink2);
      c.y += 22;
    }
    if (d.machines.length) {
      const cols: Col[] = [{ h: 'Machine', w: 146 }, { h: 'Hall', w: 26 }, { h: 'Confidence', w: 54, right: true }, { h: 'Normal', w: 40, right: true }, { h: 'Health', w: 44, right: true }, { h: 'State', w: 94, pad: 12 }, { h: 'Note', w: W - 404 }];
      let xs = heads(c, cols);
      for (const m of d.machines) {
        if (c.need(17)) xs = heads(c, cols);
        const y = c.y + 10.5;
        const name = fit(m.name, cols[0].w - 44, 8.5, 'semi');
        c.t(name, xs[0], y, 8.5, 'semi', C.ink);
        c.t(m.code, xs[0] + width(name, 8.5, 'semi') + 5, y, 7, 'mono', C.ink3);
        c.t(m.hall, xs[1], y, 8.5, 'bold', C.ink2);
        c.t(m.conf != null ? m.conf.toFixed(2) : '–', xs[2] + cols[2].w - 4, y, 8, m.tone === 'bad' ? 'monob' : 'mono', m.tone === 'bad' && m.conf != null ? C.red : C.ink, { align: 'right' });
        c.t(m.conf != null ? m.baseline.toFixed(2) : '–', xs[3] + cols[3].w - 4, y, 8, 'mono', C.ink3, { align: 'right' });
        c.t(`${(m.health * 100).toFixed(0)} %`, xs[4] + cols[4].w - 4, y, 8, 'mono', m.normalHealth - m.health > 0.05 ? C.red : C.ink, { align: 'right' });
        c.t(m.state, xs[5] + 12, y, 8, m.tone === 'bad' ? 'semi' : 'sans', C.red);
        c.field(`machine.${m.id}.note`, `${m.name} · Note`, m.note, (s) => c.t(fit(s, cols[6].w, 8, 'sans'), xs[6], y, 8, 'sans', C.ink2), cols[6].w);
        c.line(M, c.y + 15, R, c.y + 15, C.rule2, 0.5);
        c.y += 15;
      }
    }
    if (d.exposedNames.length) {
      const text = `${plural(d.exposedNames.length, 'more machine')} ${d.exposedNames.length === 1 ? 'is' : 'are'} downstream of a breach and not yet reached: ${d.exposedNames.join(', ')}.`;
      c.need(wrap(text, W, 8.5, 'sans').length * 12 + 10);
      c.y += 8;
      c.y += c.para(text, M, c.y, W, 8.5, 12, 'sans', C.amber);
    }
    c.y += 20;
  }

  {
    c.need(30 + 22 * 3);
    c.section('Events this shift', 'latest first');
    const cols: Col[] = [{ h: 'Time', w: 58 }, { h: 'Kind', w: 66 }, { h: 'What happened', w: W - 124 }];
    let xs = heads(c, cols);
    for (const e of d.events) {
      if (c.need(24)) xs = heads(c, cols);
      const y = c.y + 10.5;
      const col = e.kind === 'critical' ? C.red : e.kind === 'warning' ? C.red : e.kind === 'resolved' ? C.green : C.ink2;
      c.t(hms(e.clock), xs[0], y, 8, 'mono', C.ink2);
      c.t(KIND[e.kind], xs[1], y, 8, e.kind === 'critical' ? 'semi' : 'sans', col);
      c.t(fit(e.title, cols[2].w, 8.5, 'semi'), xs[2], y, 8.5, 'semi', C.ink);
      c.t(fit(e.body, cols[2].w, 8, 'sans'), xs[2], y + 10.5, 8, 'sans', C.ink2);
      c.line(M, c.y + 26, R, c.y + 26, C.rule2, 0.5);
      c.y += 26;
    }
    c.y += 20;
  }

  {
    c.need(30 + SOURCES.length * 15 + 70);
    c.section('Where the numbers come from');
    const cols: Col[] = [{ h: 'Source', w: 104 }, { h: 'Table', w: 168 }, { h: 'What it gives', w: W - 272 }];
    const xs = heads(c, cols);
    for (const [src, table, gives] of SOURCES) {
      const y = c.y + 10.5;
      c.t(src, xs[0], y, 8.5, 'semi', C.ink);
      c.t(table, xs[1], y, 7.5, 'mono', C.ink2);
      c.t(fit(gives, cols[2].w, 8.5, 'sans'), xs[2], y, 8.5, 'sans', C.ink);
      c.line(M, c.y + 15, R, c.y + 15, C.rule2, 0.5);
      c.y += 15;
    }
    c.y += 12;
    const notes = [
      `Every station is compared with its own normal, not with a plant-wide limit. Each station has its own alert limit from the inspection plan, between ${d.threshold.lo.toFixed(2)} and ${d.threshold.hi.toFixed(2)} this shift${d.threshold.offset ? `, shifted ${d.threshold.offset > 0 ? 'up' : 'down'} by ${Math.abs(d.threshold.offset).toFixed(2)} plant-wide` : ''}. Stations the plan leaves uninspected have no quality reading.`,
      'Money at risk is the suspect units at each stop of a flaw, priced at what a part is worth there, plus a service visit for each unit already shipped. Money saved is what flaws caught where they started would have cost at the end of the line, plus incidents stopped by an approved fix.',
      `This report was produced by the Inspektor prototype. ${d.org.company} is a fictional company, and every figure comes from a simulated plant.`,
    ];
    notes.forEach((n, i) => {
      c.need(wrap(c.say(`note.${i}`, n), W, 8.5, 'sans').length * 12 + 6);
      c.y += c.field(`note.${i}`, `Closing note ${i + 1}`, n, (s) => c.para(s, M, c.y, W, 8.5, 12, 'sans', C.ink2), W) + 7;
    });
  }
}

// ---------------------------------------------------------------------------

function build(d: ReportData, ed: Edits, pageOf: (id: string) => string) {
  const c = new Composer(ed);
  const sections: ReportSection[] = [];
  const mark = (id: string, title: string, optional: boolean, fn: () => void) => {
    if (optional && ed.hidden[id]) {
      sections.push({ id, title, page: 0, pages: 0, optional, off: true });
      return;
    }
    const first = c.pages.length + 1;
    fn();
    sections.push({ id, title, page: first, pages: c.pages.length - first + 1, optional, off: false });
  };
  mark('summary', 'Shift summary', false, () => summary(c, d, pageOf));
  for (const it of d.incidents) mark(`inc.${it.sc.id}`, `${it.sc.code} ${it.sc.short}`, true, () => incident(c, d, it));
  mark('appendix', 'Machines, events and sources', true, () => appendix(c, d));
  const edited = new Set(c.fields.filter((f) => f.edited).map((f) => f.key)).size;
  c.footers(d, edited);
  return { pages: c.pages, sections, fields: c.fields, edited };
}

/**
 * Lay the whole report out, with whatever a person has changed in it. Run only once the fonts
 * have loaded, since line breaks depend on them.
 */
export function compose(d: ReportData, ed: Edits = UNEDITED): ReportDoc {
  // page 1 points at the incident pages, so lay it out once to learn where they fall, then again
  const draft = build(d, ed, () => 'page 0');
  const where = new Map(draft.sections.map((s) => [s.id, s.page]));
  const out = build(d, ed, (id) => (where.get(`inc.${id}`) ? `page ${where.get(`inc.${id}`)}` : ''));
  const t = new Date(d.at);
  const stamp = `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}-${p2(t.getHours())}${p2(t.getMinutes())}`;
  return { ...out, file: `inspektor-quality-report-${stamp}.pdf`, title: `Shift quality report ${d.no}` };
}

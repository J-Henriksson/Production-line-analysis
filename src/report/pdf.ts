// Writes a laid-out report to a PDF file. Loaded only when someone asks for the file,
// so the PDF library and the fonts stay out of the page until then.

import { jsPDF } from 'jspdf';
import { PAGE, type Font, type Prim, type ReportDoc } from './layout';
import archivo400 from './fonts/Archivo-Regular.ttf?url';
import archivo600 from './fonts/Archivo-SemiBold.ttf?url';
import archivo700 from './fonts/Archivo-Bold.ttf?url';
import plex400 from './fonts/IBMPlexMono-Regular.ttf?url';
import plex600 from './fonts/IBMPlexMono-SemiBold.ttf?url';
import archivo400x from './fonts/Archivo-Regular-ext.ttf?url';
import archivo600x from './fonts/Archivo-SemiBold-ext.ttf?url';
import archivo700x from './fonts/Archivo-Bold-ext.ttf?url';
import plex400x from './fonts/IBMPlexMono-Regular-ext.ttf?url';
import plex600x from './fonts/IBMPlexMono-SemiBold-ext.ttf?url';

/**
 * The same faces the page uses, as files the PDF can embed. Each comes in two parts, the way the
 * web fonts do: Latin, and Latin Extended for letters such as č or ł. The second part is fetched
 * only when a report has such a letter in it.
 */
const FONTS: Record<Font, { url: string; ext: string; family: string }> = {
  sans: { url: archivo400, ext: archivo400x, family: 'Archivo' },
  semi: { url: archivo600, ext: archivo600x, family: 'ArchivoSemiBold' },
  bold: { url: archivo700, ext: archivo700x, family: 'ArchivoBold' },
  mono: { url: plex400, ext: plex400x, family: 'PlexMono' },
  monob: { url: plex600, ext: plex600x, family: 'PlexMonoSemiBold' },
};
const KEYS = Object.keys(FONTS) as Font[];
const EXT = /[\u0100-\u024f\u1e00-\u1eff]/;
const EXT_RUNS = /([\u0100-\u024f\u1e00-\u1eff]+)/;

async function base64(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const cache = new Map<string, Promise<string>>();
/** A font file as base64, fetched once. A failed fetch is forgotten so the next click can try again. */
function file(url: string) {
  let got = cache.get(url);
  if (!got) {
    got = base64(url);
    got.catch(() => cache.delete(url));
    cache.set(url, got);
  }
  return got;
}

function text(doc: jsPDF, p: Extract<Prim, { k: 'text' }>) {
  const family = FONTS[p.font].family;
  doc.setFontSize(p.size);
  doc.setTextColor(p.color);
  if (!EXT.test(p.s)) {
    doc.setFont(family, 'normal');
    doc.text(p.s, p.x, p.y, { align: p.align ?? 'left', charSpace: p.track ?? 0, baseline: 'alphabetic' });
    return;
  }
  // a string that needs both parts of the font is set run by run
  const runs = p.s.split(EXT_RUNS).filter(Boolean).map((s) => {
    const font = EXT.test(s) ? `${family}Ext` : family;
    doc.setFont(font, 'normal');
    return { s, font, w: doc.getTextWidth(s) };
  });
  const total = runs.reduce((a, r) => a + r.w, 0);
  let x = p.align === 'right' ? p.x - total : p.align === 'center' ? p.x - total / 2 : p.x;
  for (const r of runs) {
    doc.setFont(r.font, 'normal');
    doc.text(r.s, x, p.y, { baseline: 'alphabetic' });
    x += r.w;
  }
}

function draw(doc: jsPDF, p: Prim) {
  switch (p.k) {
    case 'text':
      text(doc, p);
      break;
    case 'rect':
      if (p.fill) doc.setFillColor(p.fill);
      if (p.stroke) {
        doc.setDrawColor(p.stroke);
        doc.setLineWidth(p.lw ?? 0.5);
        doc.setLineDashPattern([], 0);
      }
      doc.rect(p.x, p.y, p.w, p.h, p.fill && p.stroke ? 'FD' : p.fill ? 'F' : 'S');
      break;
    case 'line':
      doc.setDrawColor(p.color);
      doc.setLineWidth(p.lw);
      doc.setLineDashPattern(p.dash ?? [], 0);
      doc.line(p.x1, p.y1, p.x2, p.y2);
      break;
    case 'poly': {
      if (p.fill) doc.setFillColor(p.fill);
      if (p.stroke) {
        doc.setDrawColor(p.stroke);
        doc.setLineWidth(p.lw ?? 0.5);
        doc.setLineDashPattern([], 0);
      }
      // jsPDF takes a start point and then steps relative to the point before
      const steps: number[][] = [];
      for (let i = 2; i < p.pts.length; i += 2) steps.push([p.pts[i] - p.pts[i - 2], p.pts[i + 1] - p.pts[i - 1]]);
      doc.lines(steps, p.pts[0], p.pts[1], [1, 1], p.fill ? 'F' : 'S', !!p.fill);
      break;
    }
    case 'dot':
      if (p.fill) doc.setFillColor(p.fill);
      if (p.stroke) {
        doc.setDrawColor(p.stroke);
        doc.setLineWidth(p.lw ?? 0.5);
        doc.setLineDashPattern([], 0);
      }
      doc.circle(p.x, p.y, p.r, p.fill && p.stroke ? 'FD' : p.fill ? 'F' : 'S');
      break;
  }
}

/** Build the PDF and hand it to the browser as a download. */
export async function savePdf(report: ReportDoc) {
  const ext = report.pages.some((prims) => prims.some((p) => p.k === 'text' && EXT.test(p.s)));
  const [main, more] = await Promise.all([Promise.all(KEYS.map((k) => file(FONTS[k].url))), ext ? Promise.all(KEYS.map((k) => file(FONTS[k].ext))) : null]);
  const doc = new jsPDF({ unit: 'pt', format: [PAGE.w, PAGE.h], compress: true, putOnlyUsedFonts: true });
  const add = (name: string, data: string) => {
    doc.addFileToVFS(`${name}.ttf`, data);
    doc.addFont(`${name}.ttf`, name, 'normal', undefined, 'Identity-H');
  };
  KEYS.forEach((k, i) => {
    add(FONTS[k].family, main[i]);
    if (more) add(`${FONTS[k].family}Ext`, more[i]);
  });
  doc.setProperties({ title: report.title, subject: 'Shift quality report', author: 'Inspektor', creator: 'Inspektor' });
  doc.setLineJoin('round');
  doc.setLineCap('butt');
  report.pages.forEach((prims, i) => {
    if (i) doc.addPage([PAGE.w, PAGE.h]);
    for (const p of prims) draw(doc, p);
  });
  doc.save(report.file);
}

// Report: the shift on paper.
//
// The page takes one reading of the plant, lays it out as A4 pages and shows
// them. "Download PDF" writes the same pages to a file, so the preview is the
// document, not a picture of it.

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { snapshot, type ReportData } from '../report/data';
import { FACE, PAGE, compose, forgetWidths, type Prim, type ReportDoc } from '../report/layout';
import { fmtClock, useSim } from '../sim/store';
import { Icon } from '../components/Icon';

/** Line breaks depend on the fonts, so nothing is laid out before they are in. */
let fontsIn: Promise<unknown> | null = null;
const fontsReady = () =>
  (fontsIn ??= Promise.all(
    ["400 10px 'Archivo Variable'", "600 10px 'Archivo Variable'", "700 10px 'Archivo Variable'", "400 10px 'IBM Plex Mono'", "600 10px 'IBM Plex Mono'"].map((f) => document.fonts.load(f)),
  ).then(forgetWidths));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function Report() {
  const [rep, setRep] = useState<{ d: ReportData; doc: ReportDoc } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sheets = useRef<(SVGSVGElement | null)[]>([]);
  // a new reading whenever an incident opens or closes; otherwise only when asked
  const incidents = useSim((s) => Object.values(s.incidents).map((i) => `${i.id}@${i.start}:${i.resolvedAt ?? ''}`).join());

  const take = useCallback(() => {
    const d = snapshot();
    setRep({ d, doc: compose(d) });
  }, []);

  useEffect(() => {
    let live = true;
    void fontsReady().then(() => live && take());
    return () => {
      live = false;
    };
  }, [incidents, take]);

  const download = async () => {
    if (!rep || busy) return;
    setBusy(true);
    setError('');
    try {
      const { savePdf } = await import('../report/pdf');
      await savePdf(rep.doc);
    } catch (e) {
      console.error(e);
      setError('The PDF could not be made. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const when = rep ? new Date(rep.d.at) : null;
  return (
    <main className="page report-page">
      <header className="pg-head">
        <div className="pg-title">
          <h1>Report</h1>
          <p>
            The shift on paper: where the plant stands, each incident with its route, its cost and its evidence, and the actions waiting for a signature. The pages below are the file.
          </p>
        </div>
        <div className="rp-ctl">
          {rep && <span className="rep-asof mono">as of {fmtClock(rep.d.at)}</span>}
          <button className="btn line" onClick={take} disabled={!rep} title="Take a new reading of the plant">
            <Icon name="reset" size={12} />
            Refresh
          </button>
          <button className="btn solid rep-dl" onClick={download} disabled={!rep || busy}>
            <Icon name="down" size={12} />
            {busy ? 'Writing the PDF…' : 'Download PDF'}
          </button>
        </div>
      </header>
      {error && <p className="rep-err">{error}</p>}

      <div className="rep-body">
        <div className="rep-sheets">
          {!rep && <div className="sheet rep-wait">Laying out the report…</div>}
          {rep?.doc.pages.map((prims, i) => (
            <Sheet key={i} prims={prims} n={i + 1} of={rep.doc.pages.length} set={(el) => (sheets.current[i] = el)} />
          ))}
        </div>

        {rep && when && (
          <aside className="rep-side">
            <section className="rs">
              <h2>In this report</h2>
              <ol className="rep-toc">
                {rep.doc.sections.map((s) => (
                  <li key={s.page}>
                    <button onClick={() => sheets.current[s.page - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                      <span>{s.title}</span>
                      <i className="mono">{s.pages > 1 ? `p. ${s.page}–${s.page + s.pages - 1}` : `p. ${s.page}`}</i>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
            <section className="rs">
              <h2>The file</h2>
              <dl className="rep-file">
                <div><dt>Name</dt><dd className="mono">{rep.doc.file}</dd></div>
                <div><dt>Size</dt><dd>{rep.doc.pages.length} pages, A4</dd></div>
                <div><dt>Reading taken</dt><dd>{when.getDate()} {MONTHS[when.getMonth()]} {when.getFullYear()}, {fmtClock(rep.d.at)}</dd></div>
                <div><dt>Number</dt><dd className="mono">{rep.d.no}</dd></div>
              </dl>
              <p className="rs-lead">The text in the PDF is real text, so it can be searched and copied. Refresh takes a new reading; the report does not change under you while you read it.</p>
            </section>
          </aside>
        )}
      </div>
    </main>
  );
}

const ANCHOR = { right: 'end', center: 'middle' } as const;

/** One page: the drawing list as SVG, in points. */
const Sheet = memo(function Sheet({ prims, n, of, set }: { prims: Prim[]; n: number; of: number; set: (el: SVGSVGElement | null) => void }) {
  return (
    <svg className="sheet" ref={set} viewBox={`0 0 ${PAGE.w} ${PAGE.h}`} role="img" aria-label={`Page ${n} of ${of}`}>
      {prims.map((p, i) => {
        switch (p.k) {
          case 'text':
            return (
              <text key={i} x={p.x} y={p.y} fontSize={p.size} fill={p.color} fontFamily={FACE[p.font].family} fontWeight={FACE[p.font].weight} textAnchor={p.align ? ANCHOR[p.align] : undefined} letterSpacing={p.track}>
                {p.s}
              </text>
            );
          case 'rect':
            return <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} fill={p.fill ?? 'none'} stroke={p.stroke} strokeWidth={p.lw} />;
          case 'line':
            return <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={p.color} strokeWidth={p.lw} strokeDasharray={p.dash?.join(' ')} />;
          case 'poly':
            return p.fill ? (
              <polygon key={i} points={p.pts.join(' ')} fill={p.fill} />
            ) : (
              <polyline key={i} points={p.pts.join(' ')} fill="none" stroke={p.stroke} strokeWidth={p.lw} strokeLinejoin="round" />
            );
          case 'dot':
            return <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={p.fill ?? 'none'} stroke={p.stroke} strokeWidth={p.lw} />;
        }
      })}
    </svg>
  );
});

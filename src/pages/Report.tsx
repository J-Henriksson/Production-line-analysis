// Report: the shift on paper.
//
// The page takes one reading of the plant, lays it out as A4 pages and shows
// them. "Download PDF" writes the same pages to a file, so the preview is the
// document, not a picture of it.
//
// "Edit" lets a person write on it before it goes out. The passages that can be written over are
// shaded on the page; clicking one opens it, and the pages are laid out again with every key
// pressed. A remark can be added to the summary and to each incident, and a section can be left
// out. Figures, readings and the chart cannot be changed: they are what was measured.

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { snapshot, type ReportData } from '../report/data';
import { FACE, PAGE, compose, forgetWidths, type Field, type Prim } from '../report/layout';
import { useReportEdits, type Edit } from '../report/edits';
import { fmtClock, useSim } from '../sim/store';
import { Icon } from '../components/Icon';

/** Line breaks depend on the fonts, so nothing is laid out before they are in. */
let fontsIn: Promise<unknown> | null = null;
const fontsReady = () =>
  (fontsIn ??= Promise.all(
    ["400 10px 'Archivo Variable'", "600 10px 'Archivo Variable'", "700 10px 'Archivo Variable'", "400 10px 'IBM Plex Mono'", "600 10px 'IBM Plex Mono'"].map((f) => document.fonts.load(f)),
  ).then(forgetWidths));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The passage being written: which one, which of its places on the pages was clicked, what it said before, and what is in the box now. */
interface Open {
  key: string;
  n: number;
  was: Edit | undefined;
  draft: string;
}

/** Where a box sits on the layer over the pages, in the pages' own points. */
const at = (f: Field, below = false) => ({ '--pg': f.page, '--x': f.x, '--y': below ? f.y + f.h : f.y, '--w': f.w, '--h': f.h }) as CSSProperties;

export function Report() {
  const [d, setD] = useState<ReportData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Open | null>(null);
  const sheets = useRef<(SVGSVGElement | null)[]>([]);
  const editing = useReportEdits((s) => s.editing);
  const edits = useReportEdits((s) => s.edits);
  const hidden = useReportEdits((s) => s.hidden);
  const { setEditing, write, restore, leaveOut, restoreAll } = useReportEdits.getState();
  // a new reading whenever an incident opens or closes; otherwise only when asked
  const incidents = useSim((s) => Object.values(s.incidents).map((i) => `${i.id}@${i.start}:${i.resolvedAt ?? ''}`).join());

  const take = useCallback(() => setD(snapshot()), []);

  useEffect(() => {
    let live = true;
    void fontsReady().then(() => live && take());
    return () => {
      live = false;
    };
  }, [incidents, take]);

  // the pages: the reading, with whatever has been written on it
  const doc = useMemo(() => (d ? compose(d, { edits, hidden }) : null), [d, edits, hidden]);

  // each passage's place among those with the same key (an incident's title is on page 1 and on its own page)
  const places = useMemo(() => {
    const seen = new Map<string, number>();
    return (doc?.fields ?? []).map((f) => {
      const n = seen.get(f.key) ?? 0;
      seen.set(f.key, n + 1);
      return { f, n };
    });
  }, [doc]);
  const openAt = open ? (places.find((p) => p.f.key === open.key && p.n === open.n) ?? places.find((p) => p.f.key === open.key))?.f ?? null : null;
  // what has been changed, once each
  const changed = useMemo(() => places.filter((p) => p.n === 0 && p.f.edited).map((p) => p.f), [places]);
  const leftOut = doc?.sections.filter((s) => s.off).length ?? 0;

  const begin = (f: Field, n = 0) => setOpen({ key: f.key, n, was: edits[f.key], draft: f.text });
  const type = (draft: string) => {
    if (!open || !openAt) return;
    setOpen({ ...open, draft });
    write(open.key, draft, openAt.base);
  };
  const finish = useCallback(() => setOpen(null), []);
  /** Esc: the passage goes back to what it said when it was opened. */
  const undo = () => {
    if (!open) return;
    if (open.was) write(open.key, open.was.text, open.was.base);
    else restore(open.key);
    setOpen(null);
  };
  const goTo = (f: Field) => {
    setEditing(true);
    sheets.current[f.page]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    begin(f);
  };

  // the passage went away (its section was left out, or a new reading has no such line): nothing to write in
  useEffect(() => {
    if (open && !openAt) setOpen(null);
  }, [open, openAt]);
  // a click anywhere but the card or another passage is the end of writing
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest?.('.ed-card, .ed-hit, .ed-slot')) finish();
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open, finish]);

  const download = async () => {
    if (!doc || busy) return;
    setBusy(true);
    setError('');
    try {
      const { savePdf } = await import('../report/pdf');
      await savePdf(doc);
    } catch (e) {
      console.error(e);
      setError('The PDF could not be made. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const when = d ? new Date(d.at) : null;
  return (
    <main className="page report-page">
      <header className="pg-head">
        <div className="pg-title">
          <h1>Report</h1>
        </div>
        <div className="rp-ctl">
          {d && <span className="rep-asof mono">as of {fmtClock(d.at)}</span>}
          <button className="btn line" onClick={take} disabled={!d} title="Take a new reading of the plant">
            <Icon name="reset" size={12} />
            Refresh
          </button>
          <button
            className={`btn line rep-edit ${editing ? 'on' : ''}`}
            onClick={() => {
              setEditing(!editing);
              setOpen(null);
            }}
            disabled={!d}
            aria-pressed={editing}
            title="Rewrite passages, add remarks, leave sections out"
          >
            <Icon name={editing ? 'check' : 'pen'} size={12} />
            {editing ? 'Done editing' : 'Edit'}
          </button>
          <button className="btn solid rep-dl" onClick={download} disabled={!doc || busy}>
            <Icon name="down" size={12} />
            {busy ? 'Writing the PDF…' : 'Download PDF'}
          </button>
        </div>
      </header>
      {error && <p className="rep-err">{error}</p>}

      <div className="rep-body">
        <div className="rep-sheets">
          {!doc && <div className="sheet rep-wait">Laying out the report…</div>}
          {doc?.pages.map((prims, i) => (
            <Sheet key={i} prims={prims} n={i + 1} of={doc.pages.length} set={(el) => (sheets.current[i] = el)} />
          ))}
          {editing &&
            places.map(({ f, n }, i) =>
              f.empty ? (
                open?.key !== f.key && (
                  <button key={i} className="ed-slot" style={at(f)} onClick={() => begin(f, n)}>
                    <Icon name="plus" size={10} />
                    Add a remark
                  </button>
                )
              ) : (
                <button key={i} className={`ed-hit${f.edited ? ' was' : ''}${open?.key === f.key ? ' on' : ''}`} style={at(f)} onClick={() => begin(f, n)} title={`Rewrite: ${f.label}`} aria-label={`Rewrite: ${f.label}`} />
              ),
            )}
          {editing && open && openAt && (
            <Editor
              f={openAt}
              draft={open.draft}
              onType={type}
              onDone={finish}
              onUndo={undo}
              onRestore={() => {
                restore(open.key);
                setOpen(null);
              }}
            />
          )}
        </div>

        {d && doc && when && (
          <aside className="rep-side">
            {(editing || changed.length > 0 || leftOut > 0) && (
              <section className="rs">
                <div className="rs-h">
                  <h2>{changed.length || leftOut ? 'Changes' : 'Editing'}</h2>
                  {(changed.length > 0 || leftOut > 0) && (
                    <button
                      className="lnk"
                      onClick={() => {
                        restoreAll();
                        setOpen(null);
                      }}
                    >
                      Undo all
                    </button>
                  )}
                </div>
                {editing && <p className="rep-hint">Click a shaded passage on the page to rewrite it, or add a remark of your own. Figures, readings and the chart stay as measured.</p>}
                {changed.length > 0 && (
                  <ul className="rep-edits">
                    {changed.map((f) => (
                      <li key={f.key}>
                        <button onClick={() => goTo(f)}>
                          <span>{f.label}</span>
                          {f.stale && <i>reading changed</i>}
                          <small>{f.text}</small>
                        </button>
                        <button className="lnk" onClick={() => restore(f.key)}>
                          {f.remark ? 'Remove' : 'Undo'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
            <section className="rs">
              <h2>In this report</h2>
              <ol className="rep-toc">
                {doc.sections.map((s) => (
                  <li key={s.id} className={s.off ? 'off' : ''}>
                    {editing && s.optional && <input type="checkbox" checked={!s.off} onChange={(e) => leaveOut(s.id, !e.target.checked)} title={s.off ? 'Put this section back' : 'Leave this section out'} aria-label={`${s.title} is in the report`} />}
                    <button disabled={s.off} onClick={() => sheets.current[s.page - 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                      <span>{s.title}</span>
                      <i className="mono">{s.off ? 'left out' : s.pages > 1 ? `p. ${s.page}–${s.page + s.pages - 1}` : `p. ${s.page}`}</i>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
            <section className="rs">
              <h2>The file</h2>
              <dl className="rep-file">
                <div><dt>Name</dt><dd className="mono">{doc.file}</dd></div>
                <div><dt>Size</dt><dd>{doc.pages.length} pages, A4</dd></div>
                <div><dt>Reading taken</dt><dd>{when.getDate()} {MONTHS[when.getMonth()]} {when.getFullYear()}, {fmtClock(d.at)}</dd></div>
                <div><dt>Number</dt><dd className="mono">{d.no}</dd></div>
                {doc.edited > 0 && <div><dt>Written by hand</dt><dd>{doc.edited} {doc.edited === 1 ? 'passage' : 'passages'}, noted at the foot of each page</dd></div>}
              </dl>
            </section>
          </aside>
        )}
      </div>
    </main>
  );
}

/** The card a passage is written in. It hangs under the passage and moves with it as the pages are laid out again. */
function Editor({ f, draft, onType, onDone, onUndo, onRestore }: { f: Field; draft: string; onType: (s: string) => void; onDone: () => void; onUndo: () => void; onRestore: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  // as tall as what is written in it
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [draft]);
  // a newly opened passage has the cursor at its end, and the card in view
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
    card.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [f.key]);
  return (
    <div className="ed-card" ref={card} style={at(f, true)}>
      <header>
        <b>{f.label}</b>
        {f.edited && (
          <button className="lnk" onClick={onRestore}>
            {f.remark ? 'Remove the remark' : 'Back to the original'}
          </button>
        )}
      </header>
      <textarea
        ref={box}
        rows={1}
        value={draft}
        spellCheck
        placeholder={f.remark ? 'Write a remark for this page' : f.base}
        onChange={(e) => onType(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onUndo();
          } else if (e.key === 'Enter' && (f.remark ? e.ctrlKey || e.metaKey : !e.shiftKey)) {
            e.preventDefault();
            onDone();
          }
        }}
      />
      {f.stale && <p className="ed-stale">The plant has moved on since this was written. It now reads: {f.base}</p>}
      <footer>
        <span>{f.remark ? 'Ctrl + Enter to finish' : 'Enter to finish'} · Esc to undo</span>
        <button className="btn solid sm" onClick={onDone}>
          Done
        </button>
      </footer>
    </div>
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

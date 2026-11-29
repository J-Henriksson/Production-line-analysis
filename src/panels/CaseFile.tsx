import { useEffect, useRef, useState } from 'react';
import { STATION_BY_ID } from '../data/plant';
import { SCENARIO_BY_ID, type Evidence, type Scenario, type StepKind } from '../data/scenarios';
import { useSim } from '../sim/store';
import { stepClass, stepLabel, stepStates, type StepState } from '../sim/ripple';
import { useUI } from '../sim/ui';
import { ask } from '../agent/agent';
import { QUERY_SQL, approveRemote, onDatabricks, verify, type Approval, type QueryResult } from '../agent/dbx';
import { Icon } from '../components/Icon';
import { camera } from '../map/camera';
import { fmtSEK } from './Rail';
import { SpecFinding } from './SpecFinding';
import { PlanCatch } from '../pages/Policy';

export const SOURCE: Record<StepKind, string> = {
  vision: 'Camera',
  mes: 'MES',
  erp: 'ERP',
  crm: 'Support',
  iot: 'Telemetry',
  supplier: 'Supplier',
  field: 'Field',
};

export function CaseFile() {
  const id = useUI((s) => s.investigating);
  if (!id) return null;
  return <Case key={id} sc={SCENARIO_BY_ID[id]} />;
}

/** How the case reads the route: the stops in order, with the earlier deliveries set apart. */
function Route({ sc, states }: { sc: Scenario; states: StepState[] }) {
  return (
    <ol className="cf-route">
      {sc.steps.map((step, i) => (
        <li key={i} className={`cs-${stepClass(step, states[i])} ${step.earlier ? 'earlier' : ''}`}>
          <div className="rt-top"><i>{i + 1}</i><span className="mono">{step.lag}</span></div>
          <h4>{step.title}</h4>
          <p>{step.pin}</p>
          <small>{stepLabel(step, states[i])} · {SOURCE[step.kind]}</small>
        </li>
      ))}
    </ol>
  );
}

/** One claim, the table it comes from, and the query that proves it, runnable on Databricks. */
function EvidenceRow({ e, incident }: { e: Evidence; incident: string }) {
  const [open, setOpen] = useState(false);
  const [run, setRun] = useState<{ busy: boolean; r?: QueryResult; err?: string }>({ busy: false });
  const sql = run.r?.sql ?? (e.query ? QUERY_SQL[e.query] : undefined);
  const dbx = onDatabricks();
  const go = async () => {
    setOpen(true);
    setRun({ busy: true });
    try {
      setRun({ busy: false, r: await verify(e.query, e.ask, incident) });
    } catch (err) {
      setRun({ busy: false, err: (err as Error).message });
    }
  };
  return (
    <tr>
      <th>{SOURCE[e.kind]}</th>
      <td>
        {e.text}
        <div className="ev-src">
          <code>{e.source}</code>
          {sql && <button className="lnk" onClick={() => setOpen((v) => !v)}>{open ? 'Hide query' : 'Show query'}</button>}
          {dbx && (e.query || e.ask) && (
            <button className="lnk" disabled={run.busy} onClick={go}>{run.busy ? 'Running…' : run.r ? 'Run again' : 'Run in Databricks'}</button>
          )}
        </div>
        {open && (
          <div className="ev-q">
            {sql && <pre className="mono">{sql}</pre>}
            {run.r && (
              <>
                <p className="ev-meta">
                  {run.r.via === 'warehouse' ? 'Ran just now on the SQL warehouse' : 'Genie wrote and ran this query'} · {run.r.table.rows.length} rows · {(run.r.ms / 1000).toFixed(1)} s
                </p>
                {run.r.note && <p className="ev-meta">{run.r.note}</p>}
                {run.r.table.cols.length > 0 && (
                  <table className="ev-t mono">
                    <thead><tr>{run.r.table.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                    <tbody>{run.r.table.rows.slice(0, 8).map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{String(v)}</td>)}</tr>)}</tbody>
                  </table>
                )}
              </>
            )}
            {run.err && <p className="ev-meta bad">Could not run in Databricks: {run.err}</p>}
            {!dbx && <p className="ev-meta">On the Databricks App this query runs live on the SQL warehouse, and the rows appear here.</p>}
          </div>
        )}
      </td>
      <td className="stat mono">{e.stat}</td>
    </tr>
  );
}

/** Lower-case a stage name for the middle of a sentence, keeping acronyms such as QC. */
const lower = (t: string) => t.replace(/\b([A-Z])([a-z])/g, (_, a: string, b: string) => a.toLowerCase() + b);

const SOURCE_NAME: Record<StepKind, string> = { vision: 'camera', mes: 'MES', erp: 'ERP', crm: 'support', iot: 'telemetry', supplier: 'supplier', field: 'field' };

const PLAYBOOK_NOTE: Record<string, string> = {
  'Supplier lot': 'contain the lot, hold what was built with it, warn the customers who have it, and correct it with the supplier',
  'Machine wear': 'keep the machine making good parts until it can be repaired, repair it, and move tight-tolerance work meanwhile',
  'Process setting': 'correct the setting, fix what made it drift, and re-test what was made while it was off',
  'Utility supply': 'restore the supply, hold the stations that depend on it, and redo the work done on low supply',
};

type Audit = { kind: 'logged'; a: Approval } | { kind: 'failed'; err: string } | { kind: 'offline' };

function Case({ sc }: { sc: Scenario }) {
  const inc = useSim((s) => s.incidents[sc.id]);
  const st = useSim((s) => s.st);
  const support = useSim((s) => s.support);
  const resolve = useSim((s) => s.resolve);
  const [checked, setChecked] = useState<boolean[]>(() => sc.actions.map(() => true));
  const [phase, setPhase] = useState<'idle' | 'sending' | 'done'>(inc?.approved ? 'done' : 'idle');
  const [audit, setAudit] = useState<Audit | null>(null);
  const close = () => useUI.getState().investigate(null);
  const states = stepStates(sc, inc, st, support);
  const worst = sc.ladder[sc.ladder.length - 1];
  const best = sc.ladder[0];
  const names = [...new Set(sc.evidence.map((e) => SOURCE_NAME[e.kind]))];
  const sources = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const approve = async () => {
    setPhase('sending');
    const chosen = sc.actions.filter((_, i) => checked[i]).map((a) => ({ label: a.label, owner: a.owner }));
    let result: Audit = { kind: 'offline' };
    if (onDatabricks()) {
      try {
        result = { kind: 'logged', a: await approveRemote(sc.code, chosen) };
      } catch (err) {
        result = { kind: 'failed', err: (err as Error).message };
      }
    } else {
      await new Promise((r) => setTimeout(r, 900));
    }
    setAudit(result);
    resolve(sc.id);
    setPhase('done');
  };

  return (
    <div className="case-back" onClick={close}>
      <div className="casefile" onClick={(e) => e.stopPropagation()}>
        <header className="cf-head">
          <div>
            <div className="cf-kicker"><b className="mono">{sc.code}</b> Case file</div>
            <h1>{sc.title}</h1>
            <p className="cf-verdict">
              Most likely cause: <b>{sc.rootCause.title}</b> <span className="mono">{Math.round(sc.rootCause.confidence * 100)}%</span>
              <span className="cf-how"> · built by joining {sources} data on serial number, batch and lot</span>
            </p>
          </div>
          <button
            className="btn line"
            onClick={() => {
              const ui = useUI.getState();
              ui.setPins(true);
              ui.select(null);
              ui.setPage('plant');
              camera.setInset(0);
              close();
              camera.fitPlant(1000);
            }}
          >
            See the route on the plant
          </button>
          <button className="x" onClick={close} title="Close (Esc)"><Icon name="close" /></button>
        </header>

        <div className="cf-part"><span>1</span> What happened</div>
        <Route sc={sc} states={states} />

        <div className="cf-grid">
          <div className="cf-col">
            <div className="cf-part in"><span>2</span> Why we think so</div>
            <section>
              <header className="sec-h"><h3>Suspects, ranked</h3><span>every lot, machine and shift the failing pumps share</span></header>
              {sc.suspects.map((s, i) => (
                <div key={i} className={`sus ${i === 0 ? 'first' : ''}`}>
                  <div className="sus-top">
                    <span>{s.label}</span>
                    <b className="mono">{Math.round(s.p * 100)}%</b>
                  </div>
                  <div className="bar"><div style={{ width: `${s.p * 100}%` }} /></div>
                  <small>{s.detail}</small>
                </div>
              ))}
            </section>
            <section>
              <header className="sec-h"><h3>Evidence</h3><span>every claim names its table and the query behind it</span></header>
              <table className="evt">
                <tbody>
                  {sc.evidence.map((e, i) => <EvidenceRow key={i} e={e} incident={sc.id} />)}
                </tbody>
              </table>
            </section>
          </div>

          <div className="cf-col">
            <div className="cf-part in"><span>3</span> What to do</div>
            <section>
              <header className="sec-h"><h3>If nothing is done</h3><span>{sc.impact.window}</span></header>
              <dl className="figs three">
                <div><dt>Units in plant</dt><dd className="mono">{sc.impact.wip}</dd></div>
                <div><dt>Units shipped</dt><dd className="mono">{sc.impact.field.toLocaleString('sv-SE')}</dd></div>
                <div className="lead bad"><dt>Warranty and scrap exposure</dt><dd className="mono">SEK {fmtSEK(sc.impact.exposure)}</dd></div>
              </dl>
              <p className="cf-escal">
                Stopped at <b>{lower(best.stage)}</b> this costs SEK {best.per} per unit. Left until <b>{lower(worst.stage)}</b> it costs SEK {worst.per.toLocaleString('sv-SE')}: {Math.round(worst.per / best.per)}× more for the same flaw.
              </p>
              <PlanCatch sc={sc} onOpen={close} />
            </section>

            <section>
              <header className="sec-h"><h3>Recommended actions</h3><span>a person approves before anything is sent</span></header>
              <p className="cf-play">
                <b>{sc.playbook} playbook.</b> For this kind of cause the standard containment is to {PLAYBOOK_NOTE[sc.playbook] ?? 'contain, correct and prevent'}. The quantities and names below are counted from the data.
              </p>
              {sc.actions.map((a, i) => (
                <label key={i} className={`act ${checked[i] ? 'on' : ''} ${phase === 'done' && checked[i] ? 'done' : ''}`}>
                  <input type="checkbox" checked={checked[i]} disabled={phase !== 'idle'} onChange={() => setChecked((c) => c.map((v, j) => (j === i ? !v : v)))} />
                  <span className="act-box">{(checked[i] || phase === 'done') && <Icon name="check" size={12} />}</span>
                  <span className="act-main">
                    <b>{a.label}</b>
                    <small>{a.detail}</small>
                    <small className="act-why">Because: {a.why} · <code>{a.from}</code></small>
                  </span>
                  <span className="act-o">{a.owner}</span>
                </label>
              ))}
              <div className="approve">
                {phase === 'done' ? (
                  <div className={`approved ${audit?.kind === 'failed' ? 'warn' : ''}`}>
                    <Icon name="check" />
                    <div>
                      <b>Approved and dispatched. Confidence is recovering on {STATION_BY_ID[sc.origin].name}.</b>
                      <small className="mono">
                        {audit?.kind === 'logged'
                          ? `${audit.a.rows} rows written to ${audit.a.table} · signed by ${audit.a.by} · ${new Date(audit.a.at).toLocaleTimeString('sv-SE')}`
                          : audit?.kind === 'failed'
                            ? `Not logged in Databricks: ${audit.err}`
                            : 'Offline demo: on the Databricks App each approved action is written to app.approvals, signed by the person approving'}
                      </small>
                    </div>
                  </div>
                ) : (
                  <button className="btn solid" disabled={phase === 'sending' || !checked.some(Boolean)} onClick={approve}>
                    {phase === 'sending' ? (onDatabricks() ? 'Writing to Databricks…' : 'Dispatching…') : `Approve ${checked.filter(Boolean).length} actions`}
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>

        <div className="cf-more">
          {sc.spec && (
            <details>
              <summary>Prevent it next time: {sc.spec.measure.toLowerCase()}</summary>
              <SpecFinding spec={sc.spec} />
            </details>
          )}
          <details>
            <summary>Ask about this case</summary>
            <Ask sc={sc} />
          </details>
        </div>
      </div>
    </div>
  );
}

function useTyping(text: string, start: boolean, cps = 110) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!start) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(text.length, Math.floor(((now - t0) / 1000) * cps));
      setN(k);
      if (k < text.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, start, cps]);
  return text.slice(0, n);
}

function Ask({ sc }: { sc: Scenario }) {
  const [started, setStarted] = useState(false);
  const [extra, setExtra] = useState<{ q: string; a: string | null; cites?: string[] }[]>([]);
  const [draft, setDraft] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setTimeout(() => setStarted(true), 700);
    return () => clearTimeout(t);
  }, []);
  const typed = useTyping(sc.chat.a, started);
  const done = typed.length === sc.chat.a.length;
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [typed, extra]);

  const send = async () => {
    const q = draft.trim();
    if (!q) return;
    setDraft('');
    setExtra((x) => [...x, { q, a: null }]);
    const r = await ask(q, { incident: sc.id });
    setExtra((x) => x.map((m, i) => (i === x.length - 1 && m.a == null ? { q: m.q, a: r.text, cites: r.sources } : m)));
  };

  return (
    <section className="ask">
      <header className="sec-h"><h3>Ask about this case</h3><span>answers cite Unity Catalog tables</span></header>
      <div className="ask-log" ref={scroller}>
        <p className="q">{sc.chat.q}</p>
        <div className="a">
          {started ? typed : <span className="dots">…</span>}
          {done && (
            <div className="cites mono">
              {sc.chat.cites.map((c) => <span key={c}>{c}</span>)}
            </div>
          )}
        </div>
        {extra.map((m, i) => (
          <Extra key={i} q={m.q} a={m.a} cites={m.cites} />
        ))}
      </div>
      <div className="ask-in">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Which customers received pumps with this lot?" />
        <button className="x" onClick={send} title="Send"><Icon name="send" /></button>
      </div>
    </section>
  );
}

function Extra({ q, a, cites }: { q: string; a: string | null; cites?: string[] }) {
  const typed = useTyping(a ?? '', a != null);
  return (
    <>
      <p className="q">{q}</p>
      <div className="a">
        {a != null ? typed : <span className="dots">…</span>}
        {a != null && typed.length === a.length && cites && cites.length > 0 && (
          <div className="cites mono">
            {cites.map((c) => <span key={c}>{c}</span>)}
          </div>
        )}
      </div>
    </>
  );
}

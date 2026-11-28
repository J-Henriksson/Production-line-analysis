import { useEffect, useRef, useState } from 'react';
import { STATION_BY_ID } from '../data/plant';
import { SCENARIO_BY_ID, type Scenario, type StepKind } from '../data/scenarios';
import { useSim } from '../sim/store';
import { STEP_LABEL, stepStates } from '../sim/ripple';
import { useUI } from '../sim/ui';
import { ask } from '../agent/agent';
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

function Case({ sc }: { sc: Scenario }) {
  const inc = useSim((s) => s.incidents[sc.id]);
  const st = useSim((s) => s.st);
  const support = useSim((s) => s.support);
  const resolve = useSim((s) => s.resolve);
  const [checked, setChecked] = useState<boolean[]>(() => sc.actions.map(() => true));
  const [phase, setPhase] = useState<'idle' | 'sending' | 'done'>(inc?.approved ? 'done' : 'idle');
  const close = () => useUI.getState().investigate(null);
  const states = stepStates(sc, inc, st, support);
  const worst = sc.ladder[sc.ladder.length - 1];
  const best = sc.ladder[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const approve = () => {
    setPhase('sending');
    setTimeout(() => {
      resolve(sc.id);
      setPhase('done');
    }, 1300);
  };

  return (
    <div className="case-back" onClick={close}>
      <div className="casefile" onClick={(e) => e.stopPropagation()}>
        <header className="cf-head">
          <div>
            <div className="cf-kicker"><b className="mono">{sc.code}</b> Case file · built from {new Set(sc.evidence.map((e) => e.kind)).size} joined data sources</div>
            <h1>{sc.title}</h1>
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

        <ol className="cf-route">
          {sc.steps.map((step, i) => (
            <li key={i} className={`cs-${states[i]}`}>
              <div className="rt-top"><i>{i + 1}</i><span className="mono">{step.lag}</span></div>
              <h4>{step.title}</h4>
              <p>{step.pin}</p>
              <small>{step.cause ? 'Cause' : STEP_LABEL[states[i]]} · {SOURCE[step.kind]}</small>
            </li>
          ))}
        </ol>

        <div className="cf-grid">
          <div className="cf-col">
            <section>
              <header className="sec-h"><h3>Suspects, ranked</h3><span>probability given all sources</span></header>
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
              <header className="sec-h"><h3>Evidence</h3><span>every claim names its table</span></header>
              <table className="evt">
                <tbody>
                  {sc.evidence.map((e, i) => (
                    <tr key={i}>
                      <th>{SOURCE[e.kind]}</th>
                      <td>
                        {e.text}
                        <code>{e.source}</code>
                      </td>
                      <td className="stat mono">{e.stat}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            {sc.spec && <SpecFinding spec={sc.spec} />}
          </div>

          <div className="cf-col">
            <section>
              <header className="sec-h"><h3>If nothing is done</h3><span>{sc.impact.window}</span></header>
              <dl className="figs three">
                <div><dt>Units in plant</dt><dd className="mono">{sc.impact.wip}</dd></div>
                <div><dt>Units shipped</dt><dd className="mono">{sc.impact.field.toLocaleString('sv-SE')}</dd></div>
                <div className="lead bad"><dt>Warranty and scrap exposure</dt><dd className="mono">SEK {fmtSEK(sc.impact.exposure)}</dd></div>
              </dl>
              <p className="cf-escal">
                Stopped at <b>{best.stage.toLowerCase()}</b> this costs SEK {best.per} per unit. Left until <b>{worst.stage.toLowerCase()}</b> it costs SEK {worst.per.toLocaleString('sv-SE')}: {Math.round(worst.per / best.per)}× more for the same flaw.
              </p>
              <PlanCatch sc={sc} onOpen={close} />
            </section>

            <section>
              <header className="sec-h"><h3>Recommended actions</h3><span>a person approves before anything is sent</span></header>
              {sc.actions.map((a, i) => (
                <label key={i} className={`act ${checked[i] ? 'on' : ''} ${phase === 'done' && checked[i] ? 'done' : ''}`}>
                  <input type="checkbox" checked={checked[i]} disabled={phase !== 'idle'} onChange={() => setChecked((c) => c.map((v, j) => (j === i ? !v : v)))} />
                  <span className="act-box">{(checked[i] || phase === 'done') && <Icon name="check" size={12} />}</span>
                  <span className="act-main">
                    <b>{a.label}</b>
                    <small>{a.detail}</small>
                  </span>
                  <span className="act-o">{a.owner}</span>
                </label>
              ))}
              <div className="approve">
                {phase === 'done' ? (
                  <div className="approved">
                    <Icon name="check" />
                    <div>
                      <b>Approved and dispatched. Confidence is recovering on {STATION_BY_ID[sc.origin].name}.</b>
                      <small className="mono">audit A-77{sc.code.slice(-2)} · signed by the quality lead · 8D draft saved to /Workspace/quality/8D</small>
                    </div>
                  </div>
                ) : (
                  <>
                    <button className="btn line"><Icon name="doc" /> Preview 8D report</button>
                    <button className="btn solid" disabled={phase === 'sending'} onClick={approve}>
                      {phase === 'sending' ? 'Dispatching…' : `Approve ${checked.filter(Boolean).length} actions`}
                    </button>
                  </>
                )}
              </div>
            </section>

            <Ask sc={sc} />
          </div>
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

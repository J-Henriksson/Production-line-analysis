import { useEffect, useRef, useState } from 'react';
import { agentBackend, ask, type AgentReply } from '../agent/agent';
import { SUGGESTIONS } from '../agent/offline';
import { Icon } from '../components/Icon';
import { useUI } from '../sim/ui';

interface Turn {
  q: string;
  r: AgentReply | null; // null while waiting
}

/** The detective: ask anything about the plant. Offline stand-in today, Genie on Databricks later. */
export function AgentDrawer() {
  const open = useUI((s) => s.agentOpen);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const backend = agentBackend();

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [turns]);

  if (!open) return null;

  const send = async (text?: string) => {
    const q = (text ?? draft).trim();
    if (!q) return;
    setDraft('');
    setTurns((t) => [...t, { q, r: null }]);
    const r = await ask(q);
    setTurns((t) => t.map((x, i) => (i === t.length - 1 && x.r == null ? { ...x, r } : x)));
  };
  const busy = turns.some((t) => t.r == null);

  return (
    <div className="drawer agent">
      <header className="dr-head">
        <div className="dr-code mono">ASK</div>
        <div className="dr-titles">
          <h2>Detective</h2>
          <p>Ask about the plant in plain language. Every answer shows the query behind it.</p>
        </div>
        <button className="x" onClick={() => useUI.getState().setAgent(false)} title="Close (Esc)"><Icon name="close" /></button>
      </header>
      <div className={`ag-mode ${backend}`}>
        {backend === 'genie' ? (
          <><b>Powered by Databricks</b> · Genie writes and runs the SQL on the warehouse</>
        ) : (
          <><b>Offline stand-in</b> · Genie not connected. Answers come from the simulation; the SQL shows what Genie would run.</>
        )}
      </div>
      <div className="dr-scroll ag-log" ref={scroller}>
        {turns.length === 0 && (
          <div className="ag-empty">
            <p>Try one of these:</p>
            <div className="ag-sugg">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="btn line sm" onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className="ag-turn">
            <p className="ag-q">{t.q}</p>
            {t.r ? <Reply r={t.r} onAsk={busy ? undefined : send} last={i === turns.length - 1} /> : <div className="ag-a"><span className="dots">Querying…</span></div>}
          </div>
        ))}
      </div>
      <div className="ask-in ag-in">
        <input ref={input} value={draft} disabled={busy} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Which part of the line has the most faults?" />
        <button className="x" onClick={() => send()} disabled={busy} title="Send"><Icon name="send" /></button>
      </div>
    </div>
  );
}

function Reply({ r, onAsk, last }: { r: AgentReply; onAsk?: (q: string) => void; last: boolean }) {
  const [showSql, setShowSql] = useState(false);
  return (
    <div className="ag-a">
      <p>{r.text}</p>
      {r.table && (
        <table className="tbl ag-tbl">
          <thead>
            <tr>{r.table.cols.map((c) => <th key={c}>{c}</th>)}</tr>
          </thead>
          <tbody>
            {r.table.rows.map((row, i) => (
              <tr key={i}>{row.map((v, j) => <td key={j} className={typeof v === 'number' ? 'mono' : ''}>{v}</td>)}</tr>
            ))}
          </tbody>
        </table>
      )}
      {r.sql && (
        <div className="ag-sql">
          <button className="ag-sql-t" onClick={() => setShowSql((v) => !v)}>
            {showSql ? 'Hide' : 'Show'} query{r.backend === 'offline' ? ' (what Genie would run)' : ''}
          </button>
          {showSql && <pre className="mono">{r.sql}</pre>}
        </div>
      )}
      {r.sources.length > 0 && (
        <div className="cites mono">
          {r.sources.map((c) => <span key={c}>{c}</span>)}
        </div>
      )}
      {last && onAsk && r.next && r.next.length > 0 && (
        <div className="ag-sugg next">
          {r.next.map((s) => (
            <button key={s} className="btn line sm" onClick={() => onAsk(s)}>{s}</button>
          ))}
        </div>
      )}
    </div>
  );
}

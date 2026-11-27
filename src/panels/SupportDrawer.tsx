import { useState } from 'react';
import { SUPPORT_CASES } from '../data/scenarios';
import { TRIAGE_SQL, triage, type Ticket } from '../agent/triage';
import { useSim } from '../sim/store';
import { useUI } from '../sim/ui';
import { Icon } from '../components/Icon';

export function SupportDrawer() {
  const open = useUI((s) => s.supportOpen);
  const support = useSim((s) => s.support);
  const sealActive = useSim((s) => !!s.incidents.seal);
  const sealOpen = useSim((s) => !!s.incidents.seal && s.incidents.seal.resolvedAt == null);
  const [picked, setPicked] = useState<string | null>(null);
  if (!open) return null;
  const linked = sealActive && support > 6;
  return (
    <div className={`drawer ${linked ? 'st-alert' : ''}`}>
      <header className="dr-head">
        <div className="dr-code mono">CRM</div>
        <div className="dr-titles">
          <h2>Customers & field</h2>
          <p>Support cases, translated and tied to serial → batch → supplier lot</p>
        </div>
        <button className="x" onClick={() => useUI.getState().setSupport(false)} title="Close (Esc)"><Icon name="close" /></button>
      </header>
      <div className="dr-scroll">
        <dl className="figs">
          <div className={`lead ${linked ? 'bad' : ''}`}>
            <dt>Open cases, 21 days</dt>
            <dd className="mono">{support}</dd>
            <small>{linked ? '+14 against baseline' : 'within baseline'}</small>
          </div>
          <div>
            <dt>Top symptom</dt>
            <dd className="mono sm">{linked ? 'shaft_seal_leak' : 'startup_noise'}</dd>
            <small>extracted from text</small>
          </div>
          <div>
            <dt>Languages</dt>
            <dd className="mono">4</dd>
            <small>SV · EN · NO · DA</small>
          </div>
          <div>
            <dt>Tied to a lot</dt>
            <dd className="mono">{linked ? '15/17' : '0'}</dd>
            <small>by serial number</small>
          </div>
        </dl>
        {linked && (
          <p className="note-bad">
            15 of 17 leakage cases trace back to seals from supplier SUP-114. They are the far end of <b className="mono">INC-2291</b>.
          </p>
        )}
        <div className="cases">
          {SUPPORT_CASES.map((c) => (
            <article key={c.id} className={`case ${linked && c.linked ? 'linked' : ''} ${picked === c.id ? 'picked' : ''}`} onClick={() => setPicked(picked === c.id ? null : c.id)}>
              <header>
                <b className="mono">{c.id}</b>
                <span>{c.channel}</span>
                <span className="lang">{c.lang}</span>
                <span className="when">{c.days} d ago</span>
              </header>
              <h4>{c.customer}</h4>
              <p className="orig">“{c.text}”</p>
              {c.lang !== 'EN' && <p className="en">{c.en}</p>}
              <footer className="mono">
                <span className={c.symptom === 'shaft_seal_leak' && linked ? 'bad' : ''}>{c.symptom}</span>
                <span>{c.serial}</span>
                {c.lot !== '—' && <span>lot {c.lot}</span>}
                {linked && c.linked && <span className="bad">INC-2291</span>}
              </footer>
              {picked === c.id ? <TriageCard t={c} incidentOpen={sealOpen} /> : <span className="tri-hint">Triage this case →</span>}
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

function TriageCard({ t, incidentOpen }: { t: Ticket; incidentOpen: boolean }) {
  const r = triage(t, incidentOpen);
  const [copied, setCopied] = useState(false);
  const [showSql, setShowSql] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(r.reply).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="tri" onClick={(e) => e.stopPropagation()}>
      <div className={`tri-match ${r.match ? 'bad' : r.affected ? 'warn' : ''}`}>
        {r.match ? (
          <>Known issue <b className="mono">{r.match.code}</b> · {r.match.title} <span className="mono">{Math.round(r.match.confidence * 100)}%</span></>
        ) : r.affected ? (
          <>Recurring pattern, no open incident yet</>
        ) : (
          <>No known issue matches</>
        )}
      </div>
      <ol className="tri-trace mono">
        {r.trace.map((x) => <li key={x}>{x}</li>)}
      </ol>
      {r.note && <p className="tri-note">{r.note}</p>}
      <dl className="tri-figs">
        <div><dt>This unit affected</dt><dd>{r.affected == null ? 'Unknown' : r.affected ? 'Yes, suspect seal lot' : 'No'}</dd></div>
        <div>
          <dt>Recommended fix</dt>
          <dd>{r.remedy ? <>{r.remedy.label}, SEK {r.remedy.cost} <small>instead of a {r.remedy.instead}, SEK {r.remedy.insteadCost.toLocaleString('sv-SE')}</small></> : 'Standard service visit'}</dd>
        </div>
        <div><dt>Time to resolve</dt><dd>{r.resolveIn}</dd></div>
      </dl>
      <div className="tri-reply">
        <header><span>Draft reply · {r.replyLang}</span><button className="btn line sm" onClick={copy}>{copied ? 'Copied' : 'Copy reply'}</button></header>
        <p>{r.reply}</p>
      </div>
      <button className="ag-sql-t" onClick={() => setShowSql((v) => !v)}>{showSql ? 'Hide' : 'Show'} how this runs on Databricks</button>
      {showSql && <pre className="spec-sql mono">{TRIAGE_SQL}</pre>}
    </div>
  );
}

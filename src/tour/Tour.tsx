// What the demo puts on top of the app: the cards that open and close it, the line under the
// picture, and what Databricks did for each step as it comes back.

import { useEffect, useState } from 'react';
import { dbxCalls, onDatabricks, onDbxCall, type DbxCall } from '../agent/dbx';
import { ORG } from '../data/plant';
import { DEFAULT_ASSUMPTIONS, defaultPlan, planTotals, suggestedPlan } from '../data/policy';
import { SCENARIO_BY_ID } from '../data/scenarios';
import { fmtSEK } from '../sim/money';
import { Icon } from '../components/Icon';
import { useTour } from './tour';
import './tour.css';

const KIND: Record<DbxCall['kind'], string> = { warehouse: 'SQL warehouse', ai: 'AI functions', genie: 'Genie', write: 'Delta table' };
const WHAT: Record<string, string> = {
  seal_camera_drop: 'Camera confidence before and after the lot',
  seal_lot_failures: 'Leak-test failures by seal lot',
  seal_tickets_by_supplier: 'Leakage cases traced to a supplier',
  seal_lot_hardness: 'Incoming hardness of the last lots',
  station_rates: 'Defect rate per station',
  feedback_to_line: 'Customer mail tied to stations',
  feedback_read_one: 'Language and station of a new mail',
  feedback_reply_one: 'Translation and a reply',
  approvals: 'Approval written to app.approvals',
};
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** The Databricks calls made since the demo began, kept up to date. */
function useCalls(since: number) {
  const [, bump] = useState(0);
  useEffect(() => onDbxCall(() => bump((n) => n + 1)), []);
  return dbxCalls().filter((c) => c.at >= since);
}

export function Tour() {
  const t = useTour();
  const calls = useCalls(t.startedAt);

  // ?demo in the address starts it, for recording
  useEffect(() => {
    if (!new URLSearchParams(location.search).has('demo')) return;
    const id = setTimeout(() => useTour.getState().start(), 900);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('touring', t.on);
    document.body.classList.toggle('tour-await', t.on && t.awaiting);
    if (!t.on) return;
    // ahead of the app's own keys: Esc leaves the demo before it closes anything under it
    const onKey = (e: KeyboardEvent) => {
      const { stop, next, back, toggle, walk } = useTour.getState();
      if (e.key === 'Escape') stop();
      else if (e.key === ' ') toggle();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft' && walk) back();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [t.on, t.awaiting]);

  // a scenario's walk is the presenter's to tell: nothing is put on top of the app, and the keys above are all there is
  if (!t.on || t.walk) return null;
  const chapter = t.chapters.indexOf(t.chapter);
  const last = calls[calls.length - 1];
  const live = onDatabricks();
  return (
    <>
      {t.card === 'title' && <TitleCard stage={t.stage} />}
      {t.card === 'ladder' && <LadderCard stage={t.stage} />}
      {t.card === 'end' && <EndCard stage={t.stage} calls={calls} />}

      <div className={`tour-bar ${t.card === 'title' || t.card === 'end' ? 'quiet' : ''}`}>
        <div className="tour-marks">
          {t.chapters.map((c, i) => <i key={c} className={i < chapter ? 'done' : i === chapter ? 'now' : ''} />)}
        </div>
        <div className="tour-line">
          <div className="tour-chapter">{chapter + 1} · {t.chapter}{t.paused ? ' · paused' : ''}</div>
          <p className="tour-say" key={t.say}>{t.awaiting ? 'Waiting for a person to approve. Press → or click Approve.' : t.say}</p>
        </div>
        <div className="tour-dbx">
          <div className="tour-chapter">Powered by Databricks</div>
          {t.dbx ? (
            <p className="busy">{t.dbx}</p>
          ) : last ? (
            <p>{KIND[last.kind]}: {WHAT[last.name] ?? last.name}</p>
          ) : (
            <p className="dim">{live ? 'Unity Catalog · ' + ORG.catalog : 'Offline: shown from saved results'}</p>
          )}
          {last && !t.dbx && <small className="mono">{last.kind === 'write' ? `${last.rows} rows written` : `${last.rows} rows`} · {secs(last.ms)} · {calls.length} {calls.length === 1 ? 'call' : 'calls'} so far</small>}
        </div>
        <div className="tour-keys">
          <button onClick={t.toggle} title={t.paused ? 'Carry on (Space)' : 'Hold (Space)'}><Icon name={t.paused ? 'play' : 'pause'} size={13} /></button>
          <button onClick={t.next} title="Move on (→)"><Icon name="right" size={13} /></button>
          <button onClick={t.stop} title="Leave the demo (Esc)"><Icon name="close" size={13} /></button>
        </div>
      </div>
    </>
  );
}

const seal = SCENARIO_BY_ID.seal;

function TitleCard({ stage }: { stage: number }) {
  const traced = seal.evidence.find((e) => e.kind === 'crm')?.stat?.split('/')[0] ?? '15';
  const lines = [
    `${seal.supportCases} leakage complaints in three weeks.`,
    `${traced} of them from one supplier.`,
    `${seal.impact.field.toLocaleString('en-US')} pumps already in the field.`,
    'Every seal passed inspection.',
  ];
  return (
    <div className="tour-card tour-title">
      <div className="k">{ORG.company} · {ORG.site}</div>
      <ol>
        {lines.map((l, i) => <li key={l} className={stage > i ? 'in' : ''}>{l}</li>)}
      </ol>
      <p className={stage > 4 ? 'in' : ''}>The data to stop it existed on day one. It sat in four systems that never talk to each other.</p>
    </div>
  );
}

function LadderCard({ stage }: { stage: number }) {
  const top = Math.log(seal.ladder[seal.ladder.length - 1].per);
  const times = Math.round(seal.ladder[seal.ladder.length - 1].per / seal.ladder[0].per);
  return (
    <div className="tour-card tour-ladder">
      <div className="k">The same flaw, caught at four different places</div>
      <ol>
        {seal.ladder.map((r, i) => (
          <li key={r.stage} className={`${stage > i ? 'in' : ''} ${i === seal.ladder.length - 1 ? 'worst' : ''}`}>
            <span className="where">{r.stage}</span>
            <span className="bar"><i style={{ width: stage > i ? `${Math.max(4, (Math.log(r.per) / top) * 100)}%` : 0 }} /></span>
            <b className="mono">SEK {r.per.toLocaleString('en-US')}</b>
            <small>a pump · SEK {fmtSEK(r.per * r.units)} for this lot</small>
          </li>
        ))}
      </ol>
      <p className={stage > 4 ? 'in' : ''}><b>{times}× more</b> between the dock and the customer.</p>
    </div>
  );
}

function EndCard({ stage, calls }: { stage: number; calls: DbxCall[] }) {
  const [, press, test, field] = seal.ladder.map((r) => r.per * r.units);
  const plan = planTotals(suggestedPlan(DEFAULT_ASSUMPTIONS, defaultPlan()), DEFAULT_ASSUMPTIONS);
  const weeks = Math.round((plan.spend / plan.saved) * 52);
  const by = (kind: DbxCall['kind']) => calls.filter((c) => c.kind === kind);
  const sum = (list: DbxCall[], key: 'rows' | 'ms') => list.reduce((a, c) => a + c[key], 0);
  const sql = by('warehouse');
  const ai = by('ai');
  const genie = by('genie');
  const written = by('write');
  return (
    <div className="tour-card tour-end">
      <div className={`blk ${stage > 0 ? 'in' : ''}`}>
        <div className="k">This incident</div>
        <dl className="three">
          <div><dd className="mono">SEK {fmtSEK(press)}</dd><dt>caught at the press, nine minutes in</dt></div>
          <div><dd className="mono dim">SEK {fmtSEK(test)}</dd><dt>without that camera, at the leak test</dt></div>
          <div><dd className="mono dim">SEK {fmtSEK(field)}</dd><dt>found by customers, three weeks later</dt></div>
        </dl>
      </div>
      <div className={`blk ${stage > 1 ? 'in' : ''}`}>
        <div className="k">The whole plant, a year</div>
        <dl className="three">
          <div><dd className="mono">SEK {fmtSEK(plan.spend)}</dd><dt>to inspect every station the way it needs</dt></div>
          <div><dd className="mono">SEK {fmtSEK(plan.saved)}</dd><dt>of losses avoided</dt></div>
          <div><dd className="mono">{weeks} weeks</dd><dt>to pay back</dt></div>
        </dl>
      </div>
      <div className={`blk dbx ${stage > 2 ? 'in' : ''}`}>
        <div className="k">Powered by Databricks{calls.length > 0 ? ', in this demo' : ''}</div>
        {calls.length > 0 ? (
          <ul>
            {sql.length > 0 && <li><b>SQL warehouse</b> {sql.length} {sql.length === 1 ? 'statement' : 'statements'} over the plant's tables · {sum(sql, 'rows')} rows · {secs(sum(sql, 'ms'))}</li>}
            {ai.length > 0 && <li><b>AI functions</b> ai_classify and ai_gen read a new mail and wrote its reply · {secs(Math.max(...ai.map((c) => c.ms)))}</li>}
            {genie.length > 0 && <li><b>Genie</b> wrote and ran {genie.length} {genie.length === 1 ? 'query' : 'queries'}</li>}
            {written.length > 0 && <li><b>Delta table</b> {sum(written, 'rows')} approved actions written to {ORG.catalog}.app.approvals, signed</li>}
            <li><b>Unity Catalog</b> production, machine, quality and support data under one catalog, {ORG.catalog}</li>
          </ul>
        ) : (
          <p className="note">This run was shown from saved results. On the Databricks App the same steps run on the SQL warehouse, over the plant's own tables in Unity Catalog.</p>
        )}
        <div className="go">
          <button className="btn solid" onClick={() => useTour.getState().start()}>Run it again</button>
          <button className="btn line" onClick={() => useTour.getState().stop()}>Back to the plant</button>
        </div>
      </div>
    </div>
  );
}

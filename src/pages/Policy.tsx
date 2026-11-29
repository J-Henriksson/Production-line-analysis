// Inspection plan: how each station is watched, how strict it is, and what that is worth.
//
// The table is the plant's control plan. The strip above it answers the question a plant manager
// actually has: with this plan, where is each incident caught, and what would it cost without
// that one check. "Suggest a plan" picks, per station, the method whose expected saving beats
// its price by the most.

import { Fragment, useState } from 'react';
import { HALLS, STATION_BY_ID, stationsOf, type StationDef } from '../data/plant';
import { SCENARIOS, type Scenario } from '../data/scenarios';
import {
  METHODS, METHOD_BY_ID, TIERS, breakdown, caughtAt, planTotals, rateOf, suggest, withoutStation,
  type Catch, type Method, type Tier,
} from '../data/policy';
import { onDatabricks, runQuery } from '../agent/dbx';
import { thrOf, usePolicy } from '../sim/policy';
import { useUI } from '../sim/ui';
import { fmtSEK } from '../panels/Rail';

const signed = (n: number) => (n < 0 ? `−${fmtSEK(-n)}` : fmtSEK(n));

const nodeName = (id: string | null) => (id ? STATION_BY_ID[id]?.name ?? id : 'the customer');
const howLabel = (c: Catch) => (c.how === 'telemetry' ? 'machine telemetry' : c.how ? METHOD_BY_ID[c.how].label.toLowerCase() : '');

// ---------------------------------------------------------------------------
// Pieces used elsewhere: the station sheet and the case file
// ---------------------------------------------------------------------------

/** Tier, method and limit for one station, editable in place. */
export function InspectionControls({ id }: { id: string }) {
  const p = usePolicy((s) => s.plan[id]);
  const thr = usePolicy((s) => thrOf(id, s));
  const offset = usePolicy((s) => s.offset);
  const { setTier, setMethod, setStation } = usePolicy.getState();
  if (!p) return null;
  return (
    <section className="sec insp">
      <header className="sec-h">
        <h3>Inspection</h3>
        <button className="lnk" onClick={() => useUI.getState().setPage('plan')}>Whole plan</button>
      </header>
      <div className="insp-row">
        <label>
          <span>Tier</span>
          <select value={p.tier} onChange={(e) => setTier(id, e.target.value as Tier)}>
            {TIERS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <label className="grow">
          <span>Method</span>
          <select value={p.method} onChange={(e) => setMethod(id, e.target.value as Method)}>
            {METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
        <label>
          <span>Alert below</span>
          <input
            type="number" min={0.5} max={0.99} step={0.01} value={p.threshold.toFixed(2)} disabled={p.method === 'none'}
            onChange={(e) => setStation(id, { threshold: Math.max(0.5, Math.min(0.99, Number(e.target.value))) })}
          />
        </label>
      </div>
      <p className="insp-note">
        {METHOD_BY_ID[p.method].sees}.{offset !== 0 && p.method !== 'none' && <> Running at <b className="mono">{thr.toFixed(2)}</b> with the plant-wide shift.</>}
      </p>
    </section>
  );
}

/** One line in the case file: where the current plan catches this incident, and without that check. */
export function PlanCatch({ sc, onOpen }: { sc: Scenario; onOpen?: () => void }) {
  const plan = usePolicy((s) => s.plan);
  const offset = usePolicy((s) => s.offset);
  const c = caughtAt(sc, plan, offset);
  const w = c.station && c.how !== 'telemetry' ? withoutStation(sc, plan, c.station, offset) : null;
  const open = () => {
    onOpen?.();
    useUI.getState().setPage('plan');
  };
  return (
    <div className={`plan-catch ${c.escaped ? 'bad' : ''}`}>
      {c.escaped ? (
        <p>
          <b>Nothing in your inspection plan catches this</b> before {c.rung.stage.toLowerCase()}: SEK {fmtSEK(c.cost)} to contain.
        </p>
      ) : (
        <p>
          With your inspection plan this is caught at <b>{nodeName(c.station)}</b> by {howLabel(c)}: SEK {fmtSEK(c.cost)} to contain at {c.rung.stage.toLowerCase()}.
          {w && w.cost > c.cost && (
            <> Without that check it is caught {w.escaped ? 'only' : 'at'} <b>{w.escaped ? `at ${w.rung.stage.toLowerCase()}` : nodeName(w.station)}</b>: SEK {fmtSEK(w.cost)}, <b>{Math.round(w.cost / Math.max(1, c.cost))}×</b> more.</>
          )}
        </p>
      )}
      <button className="lnk" onClick={open}>Change the inspection plan</button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

export function Policy() {
  const s = usePolicy();
  const [hall, setHall] = useState<string>('all');
  const totals = planTotals(s.plan, s.assumptions);
  const net = totals.saved - totals.spend;
  const halls = HALLS.filter((h) => h.id !== 'U' && (hall === 'all' || h.id === hall));

  return (
    <div className="page policy">
      <header className="pg-head">
        <div className="pg-title">
          <h1>Inspection plan</h1>
          <p>
            How each station is watched and how strict it is. A video model sees what only shows in motion; an image model sees the finished surface; a sensor sees one measured value. Change a station and every incident below is re-priced: where it is caught, and what it would cost without that check.
          </p>
        </div>
        <dl className="pg-figs">
          <div><dt>Inspection spend</dt><dd className="mono">{fmtSEK(totals.spend)}<small> /yr</small></dd></div>
          <div><dt>Expected losses avoided</dt><dd className="mono">{fmtSEK(totals.saved)}<small> /yr</small></dd></div>
          <div className={net < 0 ? 'bad' : ''}><dt>Net</dt><dd className="mono">{signed(net)}<small> /yr</small></dd></div>
          <div><dt>Stations inspected</dt><dd className="mono">{totals.inspected}<small> of {totals.stations}</small></dd></div>
        </dl>
      </header>

      <section className="pl-sec">
        <header className="sec-h">
          <h3>Where each incident is caught with this plan</h3>
          <span>machine faults are always caught by telemetry; product flaws only where the method can see them</span>
        </header>
        <div className="pl-catches">
          {SCENARIOS.map((sc) => <CatchCard key={sc.id} sc={sc} />)}
        </div>
      </section>

      <section className="pl-sec">
        <header className="sec-h pl-bar">
          <h3>Stations</h3>
          <div className="seg">
            <button className={hall === 'all' ? 'on' : ''} onClick={() => setHall('all')}>All halls</button>
            {HALLS.filter((h) => h.id !== 'U').map((h) => (
              <button key={h.id} className={hall === h.id ? 'on' : ''} onClick={() => setHall(h.id)} title={h.name}>{h.short}</button>
            ))}
          </div>
          <div className="top-fill" />
          <span className="pl-origin">{s.origin === 'suggested' ? 'Suggested plan' : s.origin === 'edited' ? 'Edited plan' : 'Default plan'}</span>
          <button className="btn line sm" onClick={s.resetDefault}>Reset to default</button>
          <button className="btn solid sm" onClick={s.applySuggested} title="For each station, the method whose expected saving beats its cost by the most, using each station's defect rate">Suggest a plan</button>
        </header>
        <DbxRates />
        <table className="pl-t">
          <thead>
            <tr>
              <th>Station</th>
              <th className="num">Part value</th>
              <th>Tier</th>
              <th>Method</th>
              <th className="num">Alert below</th>
              <th className="num" title="Share of parts with a flaw at this station">Defect rate</th>
              <th className="num">Bad parts /yr</th>
              <th className="num">Cost /yr</th>
              <th className="num" title="Click a figure to see how it is worked out">Avoids /yr</th>
              <th>Suggested</th>
            </tr>
          </thead>
          {halls.map((h) => (
            <tbody key={h.id}>
              <tr className="pl-hall"><th colSpan={10}>Hall {h.id} · {h.name}</th></tr>
              {stationsOf(h.id).filter((d) => !d.machineOnly).map((d) => <Row key={d.id} def={d} />)}
            </tbody>
          ))}
        </table>
        <p className="pl-foot">Utilities (compressed air, coolant, cooling) have no product of their own. Machine telemetry watches them, whatever the plan.</p>
      </section>

      <Assumptions />
    </div>
  );
}

function CatchCard({ sc }: { sc: Scenario }) {
  const plan = usePolicy((s) => s.plan);
  const offset = usePolicy((s) => s.offset);
  const c = caughtAt(sc, plan, offset);
  const w = c.station && c.how !== 'telemetry' ? withoutStation(sc, plan, c.station, offset) : null;
  return (
    <div className={`pl-card ${c.escaped ? 'bad' : ''}`}>
      <div className="pl-card-h">
        <b>{sc.short}</b>
        <span className="mono">{sc.code}</span>
      </div>
      <ol className="pl-ladder">
        {sc.ladder.map((r) => (
          <li key={r.stage} className={r === c.rung ? (c.escaped ? 'on bad' : 'on') : ''}>
            <span>{r.stage}</span>
            <b className="mono">{fmtSEK(r.per * r.units)}</b>
          </li>
        ))}
      </ol>
      <p>
        {c.escaped ? (
          <>Not caught by any station in the plan. It surfaces at <b>{c.rung.stage.toLowerCase()}</b>.</>
        ) : (
          <>Caught at <b>{nodeName(c.station)}</b> by {howLabel(c)}.</>
        )}
        {w && w.cost > c.cost && (
          <> Without it: <b>{w.escaped ? w.rung.stage.toLowerCase() : nodeName(w.station)}</b>, SEK {fmtSEK(w.cost)}.</>
        )}
      </p>
    </div>
  );
}

function Row({ def }: { def: StationDef }) {
  const p = usePolicy((s) => s.plan[def.id]);
  const a = usePolicy((s) => s.assumptions);
  const { setTier, setMethod, setStation, setRate } = usePolicy.getState();
  const [open, setOpen] = useState(false);
  const g = suggest(def, a);
  const b = breakdown(def, p.method, a);
  const own = a.rates?.[def.id] != null;
  const same = g.method === p.method && g.tier === p.tier;
  return (
    <Fragment>
      <tr className={p.method === 'none' ? 'off' : ''}>
        <td>
          <button className="pl-st" onClick={() => { useUI.getState().setPage('plant'); useUI.getState().select(def.id); }}>
            <span className="mono">{def.id}</span> {def.name}
          </button>
          {def.gate && <span className="pl-gate" title="Inspection gate">gate</span>}
        </td>
        <td className="num mono">{fmtSEK(def.value)}</td>
        <td>
          <select className={`pl-tier t-${p.tier}`} value={p.tier} onChange={(e) => setTier(def.id, e.target.value as Tier)}>
            {TIERS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </td>
        <td>
          <select value={p.method} onChange={(e) => setMethod(def.id, e.target.value as Method)}>
            {METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </td>
        <td className="num">
          <input
            type="number" min={0.5} max={0.99} step={0.01} value={p.threshold.toFixed(2)} disabled={p.method === 'none'}
            onChange={(e) => setStation(def.id, { threshold: Math.max(0.5, Math.min(0.99, Number(e.target.value))) })}
          />
        </td>
        <td className="num">
          <span className={`pl-rate ${own ? 'own' : ''}`} title={own ? (a.ratesFrom?.source === 'databricks' ? 'Measured in Databricks' : 'Typed in') : 'The default rate for every station'}>
            <input
              type="number" min={0} max={100} step={0.01} value={+(rateOf(def, a) / 1e4).toFixed(3)}
              onChange={(e) => setRate(def.id, e.target.value === '' ? null : Math.max(0, Number(e.target.value)) * 1e4)}
            />
            <small>%</small>
          </span>
        </td>
        <td className="num mono">{Math.round(b.bad).toLocaleString('sv-SE')}</td>
        <td className="num mono">{b.cost ? fmtSEK(b.cost) : '—'}</td>
        <td className={`num mono ${b.saved < b.cost ? 'neg' : ''}`}>
          {b.saved ? <button className="pl-why" onClick={() => setOpen((v) => !v)} title="How this is worked out">{fmtSEK(b.saved)}</button> : '—'}
        </td>
        <td className={`pl-sugg ${same ? 'same' : ''}`}>
          {same ? 'as set' : `${METHOD_BY_ID[g.method].label} · ${g.tier}`}
        </td>
      </tr>
      {open && (
        <tr className="pl-sum">
          <td colSpan={10}>
            <ol>
              <li><b className="mono">{Math.round(b.units).toLocaleString('sv-SE')}</b> parts a year <span>({def.uph} an hour × {a.hours.toLocaleString('sv-SE')} hours)</span></li>
              <li>× <b className="mono">{(b.rate / 1e4).toFixed(3)} %</b> with a flaw <span>({own ? (a.ratesFrom?.source === 'databricks' ? 'measured in Databricks' : 'typed in') : 'the default rate'})</span> = <b className="mono">{Math.round(b.bad).toLocaleString('sv-SE')}</b> bad parts</li>
              <li>× <b className="mono">{Math.round(b.detect * 100)} %</b> that a {METHOD_BY_ID[p.method].label.toLowerCase()} picks up at this kind of station = <b className="mono">{Math.round(b.caught).toLocaleString('sv-SE')}</b> caught here</li>
              <li>
                × <b className="mono">SEK {Math.round(b.perCatch).toLocaleString('sv-SE')}</b> saved on each <span>
                  (caught here it costs SEK {Math.round(b.here).toLocaleString('sv-SE')}, half the part's value; missed, it costs SEK {Math.round(b.later).toLocaleString('sv-SE')} on average:
                  {b.next ? ` ${b.next.name} catches 9 in 10 at a higher part value, and 1 in 10 reaches a customer at SEK ${a.fieldCost.toLocaleString('sv-SE')}` : ` it reaches a customer at SEK ${a.fieldCost.toLocaleString('sv-SE')}`})
                </span>
              </li>
              <li>= <b className="mono">SEK {fmtSEK(b.saved)}</b> a year, against <b className="mono">SEK {fmtSEK(b.cost)}</b> for the check itself</li>
            </ol>
          </td>
        </tr>
      )}
    </Fragment>
  );
}

/** Fills each station's defect rate from what Databricks has measured over the last 30 days. */
function DbxRates() {
  const from = usePolicy((s) => s.assumptions.ratesFrom);
  const { setRates, clearRates } = usePolicy.getState();
  const [st, setSt] = useState<{ busy: boolean; msg?: string; bad?: boolean }>({ busy: false });
  const dbx = onDatabricks();
  const load = async () => {
    setSt({ busy: true });
    try {
      const r = await runQuery('station_rates');
      const id = r.table.cols.indexOf('station_id');
      const ppm = r.table.cols.indexOf('defects_per_million');
      const rates: Record<string, number> = {};
      for (const row of r.table.rows) {
        const sid = String(row[id]);
        if (STATION_BY_ID[sid] && Number.isFinite(Number(row[ppm]))) rates[sid] = Number(row[ppm]);
      }
      const n = Object.keys(rates).length;
      if (!n) throw new Error('the query returned no station the plant knows');
      setRates(rates, 'databricks');
      setSt({ busy: false, msg: `${n} stations updated in ${(r.ms / 1000).toFixed(1)} s. Press Suggest a plan to re-plan with them.` });
    } catch (err) {
      setSt({ busy: false, bad: true, msg: `Could not read rates from Databricks: ${(err as Error).message}` });
    }
  };
  return (
    <div className="pl-dbx">
      <div>
        <b>Defect rates</b>{' '}
        {from
          ? from.source === 'databricks'
            ? <>measured in Databricks for {from.stations} stations (last 30 days, <code>silver.station_quality_1m</code>); the rest use the default.</>
            : <>typed in for {from.stations} stations; the rest use the default.</>
          : <>every station uses the default of {(usePolicy.getState().assumptions.flawsPerMillion / 1e4).toFixed(3)} %. Load the measured rates, or type a station's own.</>}
        {st.msg && <span className={`pl-dbx-msg ${st.bad ? 'bad' : ''}`}> {st.msg}</span>}
      </div>
      {from && <button className="btn line sm" onClick={clearRates}>Back to default rates</button>}
      <button className="btn line sm" disabled={!dbx || st.busy} onClick={load} title={dbx ? 'Runs server/queries/station_rates.sql on the SQL warehouse' : 'Runs on the Databricks App'}>
        {st.busy ? 'Reading…' : 'Load from Databricks'}
      </button>
    </div>
  );
}

function Assumptions() {
  const a = usePolicy((s) => s.assumptions);
  const { setAssumptions, setCost } = usePolicy.getState();
  const num = (v: string) => Math.max(0, Number(v) || 0);
  return (
    <section className="pl-sec pl-assume">
      <header className="sec-h">
        <h3>Assumptions</h3>
        <span>every yearly figure on this page comes from these; change them to match your plant</span>
      </header>
      <div className="pl-ass">
        <label><span>Operating hours per year</span><input type="number" step={100} value={a.hours} onChange={(e) => setAssumptions({ hours: num(e.target.value) })} /></label>
        <label><span>Default defect rate, % of parts</span><input type="number" step={0.01} value={+(a.flawsPerMillion / 1e4).toFixed(3)} onChange={(e) => setAssumptions({ flawsPerMillion: num(e.target.value) * 1e4 })} /></label>
        <label><span>Long-run cost of one bad part that reaches a customer (SEK)</span><input type="number" step={100} value={a.fieldCost} onChange={(e) => setAssumptions({ fieldCost: num(e.target.value) })} /></label>
        {METHODS.filter((m) => m.id !== 'none').map((m) => (
          <label key={m.id}><span>{m.label}, SEK per station per year</span><input type="number" step={1000} value={a.costs[m.id]} onChange={(e) => setCost(m.id, num(e.target.value))} /></label>
        ))}
      </div>
      <p className="pl-foot">
        A station's yearly saving is: parts a year × its defect rate = bad parts; × the share its method picks up = parts caught; × what each catch saves. A catch here costs half the part's value. Missed, it is caught at the next inspection gate at a higher part value, or 1 time in 10 it reaches a customer at the long-run cost above (warranty, a service visit or a rebuilt pump; a seal-kit swap alone is about SEK 1,800). Click any yearly figure in the table to see its sum. Defect rates can be measured in Databricks; how much each method picks up is engineering judgement, not measured data.
      </p>
    </section>
  );
}

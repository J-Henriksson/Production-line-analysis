// Inspection plan: how each station is watched, how strict it is, and what that is worth.
//
// The table is the plant's control plan. The strip above it answers the question a plant manager
// actually has: with this plan, where is each incident caught, and what would it cost without
// that one check. "Suggest a plan" picks, per station, the method whose expected saving beats
// its price by the most.

import { useState } from 'react';
import { HALLS, STATION_BY_ID, stationsOf, type StationDef } from '../data/plant';
import { SCENARIOS, type Scenario } from '../data/scenarios';
import {
  METHODS, METHOD_BY_ID, TIERS, caughtAt, planTotals, savedPerYear, suggest, withoutStation,
  type Catch, type Method, type Tier,
} from '../data/policy';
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
          <button className="btn solid sm" onClick={s.applySuggested} title="For each station, the method whose expected saving beats its cost by the most">Suggest a plan</button>
        </header>
        <table className="pl-t">
          <thead>
            <tr>
              <th>Station</th>
              <th className="num">Part value</th>
              <th>Tier</th>
              <th>Method</th>
              <th className="num">Alert below</th>
              <th className="num">Cost /yr</th>
              <th className="num">Avoids /yr</th>
              <th>Suggested</th>
            </tr>
          </thead>
          {halls.map((h) => (
            <tbody key={h.id}>
              <tr className="pl-hall"><th colSpan={8}>Hall {h.id} · {h.name}</th></tr>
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
  const { setTier, setMethod, setStation } = usePolicy.getState();
  const g = suggest(def, a);
  const saved = savedPerYear(def, p.method, a);
  const cost = a.costs[p.method];
  const same = g.method === p.method && g.tier === p.tier;
  return (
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
      <td className="num mono">{cost ? fmtSEK(cost) : '—'}</td>
      <td className={`num mono ${saved < cost ? 'neg' : ''}`}>{saved ? fmtSEK(saved) : '—'}</td>
      <td className={`pl-sugg ${same ? 'same' : ''}`}>
        {same ? 'as set' : `${METHOD_BY_ID[g.method].label} · ${g.tier}`}
      </td>
    </tr>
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
        <label><span>Flaws per million units, per station</span><input type="number" step={50} value={a.flawsPerMillion} onChange={(e) => setAssumptions({ flawsPerMillion: num(e.target.value) })} /></label>
        <label><span>Cost of a flaw that reaches a customer (SEK)</span><input type="number" step={100} value={a.fieldCost} onChange={(e) => setAssumptions({ fieldCost: num(e.target.value) })} /></label>
        {METHODS.filter((m) => m.id !== 'none').map((m) => (
          <label key={m.id}><span>{m.label}, SEK per station per year</span><input type="number" step={1000} value={a.costs[m.id]} onChange={(e) => setCost(m.id, num(e.target.value))} /></label>
        ))}
      </div>
      <p className="pl-foot">
        A station's yearly saving is the flaws it sees (units per hour × hours × flaw rate × how much of a flaw its method picks up at that kind of equipment) times what each catch saves over the next inspection gate downstream, where the part is worth more and a tenth of flaws get through to the customer. How much each method picks up is engineering judgement, not measured data.
      </p>
    </section>
  );
}

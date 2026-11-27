// Ripple: one screen for the question "how far has this gone, and what will
// it cost by the time it gets there?"
//
// The chart is a plant seismograph. Every row is a camera station in process
// order, time runs left to right, and ink appears only where a station has
// drifted from its own normal. A flaw shows up as a stain that steps down
// the page from station to station.

import { useEffect, useRef } from 'react';
import { HALLS, STATIONS, STATION_BY_ID, stationsOf } from '../data/plant';
import { SCENARIO_BY_ID, type Scenario } from '../data/scenarios';
import { HIST, TICK, TIME_SCALE, activeIncidents, nodeState, useSim } from '../sim/store';
import { BLAST, STEP_LABEL, atRisk, isHit, plantReach, stepFrom, stepStates } from '../sim/ripple';
import { selectStation } from '../map/dynamic';
import { SOURCE } from '../panels/CaseFile';
import { ReachStrip, fmtSEK } from '../panels/Rail';
import { useUI } from '../sim/ui';

const ROW = 15;
const GAP = 1;
const HALL_GAP = 9;
const MSTRIP = 4; // bottom of each row: the machine's own drift
const FLOOR = 0.034; // drift smaller than this is treated as normal
const FUTURE = 0.2; // share of the width given to what has not happened yet

// row layout, shared by the labels and the canvas
const ROWS: { id: string; y: number }[] = [];
const BANDS: { hall: string; y: number; h: number }[] = [];
{
  let y = 0;
  for (const h of HALLS) {
    const list = stationsOf(h.id);
    BANDS.push({ hall: h.id, y, h: list.length * (ROW + GAP) - GAP });
    for (const s of list) {
      ROWS.push({ id: s.id, y });
      y += ROW + GAP;
    }
    y += HALL_GAP;
  }
}
const CHART_H = ROWS[ROWS.length - 1].y + ROW;
const ROW_Y = Object.fromEntries(ROWS.map((r) => [r.id, r.y]));
const PAST_MIN = (HIST * TICK * TIME_SCALE) / 60;

export function Ripple() {
  const incidents = useSim((s) => s.incidents);
  const st = useSim((s) => s.st);
  const support = useSim((s) => s.support);
  const open = activeIncidents(incidents);
  const withStates = open.map(({ sc, inc }) => ({ sc, inc, states: stepStates(sc, inc, st, support) }));
  const reach = plantReach(st, withStates);
  const sek = withStates.reduce((a, { sc, states }) => a + atRisk(sc, states), 0);
  const calm = reach.hit === 0 && reach.exposed === 0;

  return (
    <main className="page ripple-page">
      <header className="pg-head">
        <div className="pg-title">
          <h1>Ripple</h1>
          <p>
            A flaw rarely stays where it starts. Each row is one machine, in the order parts move through the plant. Colour is the product drifting from its own normal; the thin line under it is the machine doing the same. A spreading problem reads as a stain stepping down the page.
          </p>
        </div>
        <div className="pg-reach">
          <ReachStrip bare />
          <dl className="pg-figs">
            <div className={reach.hit ? 'bad' : ''}><dd>{reach.hit}</dd><dt>machines affected</dt></div>
            <div className={reach.exposed ? 'warn' : ''}><dd>{reach.exposed}</dd><dt>exposed downstream</dt></div>
            <div><dd>{reach.halls}<small>/{HALLS.length}</small></dd><dt>halls touched</dt></div>
            <div className={sek ? 'bad' : ''}><dd>{sek ? fmtSEK(sek) : '0'}</dd><dt>SEK at risk now</dt></div>
          </dl>
        </div>
      </header>

      <div className="rp-body">
        <section className="seis">
          <header className="seis-h">
            <h2>Plant seismograph</h2>
            <div className="seis-key">
              <span><i className="k-dev" />product drift</span>
              <span><i className="k-breach" />machine drift</span>
              <span><i className="k-expo" />exposed, not yet reached</span>
              <span><i className="k-fc" />predicted breach</span>
              <span><i className="k-route" />route of the flaw</span>
            </div>
          </header>
          <Seismograph />
        </section>

        <aside className="rp-side">
          {calm && open.length === 0 && (
            <section className="rs">
              <h2>Nothing is travelling</h2>
              <p className="rs-lead">All {STATIONS.length} machines are inside their own normal. Start a flaw from <b>Scenarios</b> to watch it move.</p>
            </section>
          )}
          {withStates.map(({ sc, states }) => (
            <IncidentSide key={sc.id} sc={sc} states={states} />
          ))}
          <Blast />
        </aside>
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------

function Seismograph() {
  const theme = useUI((s) => s.theme);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const st = useSim((s) => s.st);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const wrap = wrapRef.current!;
    const ctx = canvas.getContext('2d')!;
    const css = getComputedStyle(document.documentElement);
    const C = (n: string) => css.getPropertyValue(n).trim();
    const ink = C('--ink');
    const red = C('--red');
    const amber = C('--amber');
    const blue = C('--blue');
    const rule = C('--rule');
    let hatch: CanvasPattern | null = null;
    {
      const p = document.createElement('canvas');
      p.width = p.height = 6;
      const x = p.getContext('2d')!;
      x.strokeStyle = amber;
      x.lineWidth = 1.6;
      x.beginPath();
      x.moveTo(-1, 7);
      x.lineTo(7, -1);
      x.moveTo(-4, 4);
      x.lineTo(4, -4);
      x.moveTo(2, 10);
      x.lineTo(10, 2);
      x.stroke();
      hatch = ctx.createPattern(p, 'repeat');
    }

    let W = 0;
    const draw = () => {
      const s = useSim.getState();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = wrap.clientWidth;
      if (!w) return;
      if (w !== W) {
        W = w;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round((CHART_H + 26) * dpr);
        canvas.style.height = `${CHART_H + 26}px`;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, CHART_H + 26);
      const nowX = Math.round(w * (1 - FUTURE));
      const cell = nowX / HIST;
      const pxPerMin = nowX / PAST_MIN;

      for (const { id, y } of ROWS) {
        const def = STATION_BY_ID[id];
        const r = s.st[id];
        // quiet track
        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.07;
        ctx.fillRect(0, y, nowX, ROW);
        ctx.globalAlpha = 1;
        // drift
        const h = r.hist;
        const off = HIST - h.length;
        for (let j = 0; j < h.length; j++) {
          // average three samples so camera noise does not read as drift
          const dev = def.baseline - (h[j] + h[Math.max(0, j - 1)] + h[Math.min(h.length - 1, j + 1)]) / 3;
          if (dev < FLOOR) continue;
          const v = Math.min(1, (dev - FLOOR) / 0.18);
          ctx.fillStyle = red;
          ctx.globalAlpha = 0.14 + v * 0.86;
          ctx.fillRect((off + j) * cell, y, cell + 0.6, ROW - MSTRIP);
        }
        // the machine's own drift, in ink along the bottom of the row
        const hh = r.hHist;
        const hoff = HIST - hh.length;
        ctx.fillStyle = ink;
        for (let j = 0; j < hh.length; j++) {
          const dev = def.health - hh[j];
          if (dev < 0.03) continue;
          ctx.globalAlpha = Math.min(1, 0.25 + ((dev - 0.03) / 0.16) * 0.75);
          ctx.fillRect((hoff + j) * cell, y + ROW - MSTRIP, cell + 0.6, MSTRIP);
        }
        ctx.globalAlpha = 1;
        // what has not happened yet
        const fx = nowX + 1;
        const fw = w - fx;
        if (r.status === 'alert' || r.mstatus === 'fault') {
          ctx.fillStyle = red;
          ctx.globalAlpha = 0.16;
          ctx.fillRect(fx, y, fw, ROW);
          ctx.globalAlpha = 1;
        } else if (r.risk && hatch) {
          ctx.fillStyle = hatch;
          ctx.globalAlpha = 0.6;
          ctx.fillRect(fx, y, fw, ROW);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = ink;
          ctx.globalAlpha = 0.03;
          ctx.fillRect(fx, y, fw, ROW);
          ctx.globalAlpha = 1;
        }
        if (r.forecast != null) {
          const x = Math.min(w - 4, nowX + r.forecast * pxPerMin);
          ctx.fillStyle = blue;
          ctx.fillRect(nowX + 1, y + ROW / 2 - 0.75, x - nowX - 1, 1.5);
          ctx.beginPath();
          ctx.moveTo(x, y + 2);
          ctx.lineTo(x + 5, y + ROW / 2);
          ctx.lineTo(x, y + ROW - 2);
          ctx.closePath();
          ctx.fill();
        }
      }

      // route of each flaw: onset to onset
      const tx = (t: number) => nowX - ((s.t - t) / (HIST * TICK)) * nowX;
      for (const inc of Object.values(s.incidents)) {
        if (inc.resolvedAt != null) continue;
        const sc = SCENARIO_BY_ID[inc.id];
        if (!sc) continue;
        ctx.strokeStyle = ink;
        ctx.fillStyle = ink;
        ctx.lineWidth = 1.4;
        sc.steps.forEach((step, i) => {
          const to = s.st[step.node];
          if (!to || to.hitAt == null) return;
          const x1 = tx(to.hitAt);
          const y1 = ROW_Y[step.node] + ROW / 2;
          const fromId = stepFrom(sc, i);
          const from = fromId ? s.st[fromId] : null;
          if (from && from.hitAt != null && fromId) {
            const x0 = tx(from.hitAt);
            const y0 = ROW_Y[fromId] + ROW / 2;
            if (x1 > 0) {
              ctx.beginPath();
              ctx.moveTo(Math.max(0, x0), x0 < 0 ? y0 + ((y1 - y0) * (0 - x0)) / (x1 - x0 || 1) : y0);
              ctx.lineTo(x1, y1);
              ctx.stroke();
            }
          }
          if (x1 >= 0) {
            ctx.beginPath();
            ctx.arc(x1, y1, 3.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = C('--on-ink');
            ctx.beginPath();
            ctx.arc(x1, y1, 1.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = ink;
          }
        });
      }

      // now line and time axis
      ctx.fillStyle = ink;
      ctx.fillRect(nowX, 0, 1, CHART_H + 5);
      ctx.font = "500 10.5px 'IBM Plex Mono', ui-monospace, monospace";
      ctx.textBaseline = 'top';
      ctx.fillStyle = C('--ink-3');
      for (let m = 5; m < PAST_MIN; m += 5) {
        const x = nowX - m * pxPerMin;
        ctx.fillStyle = rule;
        ctx.fillRect(Math.round(x), CHART_H + 2, 1, 4);
        ctx.fillStyle = C('--ink-3');
        ctx.textAlign = 'center';
        ctx.fillText(`−${m} min`, x, CHART_H + 10);
      }
      for (let m = 5; nowX + m * pxPerMin < w - 16; m += 5) {
        const x = nowX + m * pxPerMin;
        ctx.fillStyle = rule;
        ctx.fillRect(Math.round(x), CHART_H + 2, 1, 4);
        ctx.fillStyle = C('--ink-3');
        ctx.textAlign = 'center';
        ctx.fillText(`+${m}`, x, CHART_H + 10);
      }
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.fillText('now', nowX, CHART_H + 10);
    };

    draw();
    const unsub = useSim.subscribe(draw);
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => {
      unsub();
      ro.disconnect();
    };
  }, [theme]);

  return (
    <div className="seis-grid" style={{ height: CHART_H + 26 }}>
      <div className="seis-labels">
        {BANDS.map((b) => (
          <div key={b.hall} className="sb" style={{ top: b.y, height: b.h }}>
            <b>{b.hall}</b>
          </div>
        ))}
        {ROWS.map(({ id, y }) => {
          const def = STATION_BY_ID[id];
          const state = st[id].mstatus !== 'ok' && nodeState(st[id]) !== 'alert' ? 'warn' : nodeState(st[id]);
          return (
            <button key={id} className={`sl st-${state}`} style={{ top: y, height: ROW }} onClick={() => selectStation(id)} title="Open this station">
              <span>{def.name}</span>
            </button>
          );
        })}
      </div>
      <div className="seis-plot" ref={wrapRef}>
        <canvas ref={canvasRef} />
      </div>
      <div className="seis-vals mono">
        {ROWS.map(({ id, y }) => {
          const r = st[id];
          const state = nodeState(r);
          return (
            <span key={id} className={`sv st-${state}`} style={{ top: y, height: ROW }}>
              {STATION_BY_ID[id].machineOnly ? `${(r.health * 100).toFixed(0)}%` : r.conf.toFixed(2)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function IncidentSide({ sc, states }: { sc: Scenario; states: ReturnType<typeof stepStates> }) {
  const max = Math.max(...sc.ladder.map((r) => r.per));
  const first = sc.ladder[0];
  const last = sc.ladder[sc.ladder.length - 1];
  return (
    <>
      <section className="rs">
        <header className="rs-h">
          <h2>The same flaw, {sc.ladder.length} prices</h2>
          <span className="mono">{sc.code}</span>
        </header>
        <p className="rs-lead">
          What it costs to stop <b>{sc.short.toLowerCase()}</b>, depending on how far it is allowed to travel.
        </p>
        <ol className="ladder">
          {sc.ladder.map((r, i) => {
            const frac = r.per / max;
            return (
              <li key={i} className={i === sc.ladder.length - 1 ? 'worst' : ''}>
                <div className="ld-top">
                  <b>{r.stage}</b>
                  <span className="mono">SEK {r.per.toLocaleString('sv-SE')}<small> / unit</small></span>
                </div>
                <div className="ld-bar"><div style={{ width: `max(3px, ${frac * 100}%)` }} /></div>
                <div className="ld-sub">
                  <span>{r.action}</span>
                  <span className="mono">{r.units.toLocaleString('sv-SE')} units · SEK {fmtSEK(r.per * r.units)}</span>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="rs-punch">
          <b>{Math.round(last.per / first.per)}×</b> between the first place it could be caught and the last.
        </p>
        <button className="btn solid" onClick={() => useUI.getState().investigate(sc.id)}>Open case {sc.code}</button>
      </section>

      <section className="rs">
        <header className="rs-h">
          <h2>How it travels</h2>
        </header>
        <ol className="hops">
          {sc.steps.map((step, i) => (
            <li key={i} className={`cs-${states[i]}`} onClick={() => STATION_BY_ID[step.node] && selectStation(step.node)}>
              <i className="hn">{i + 1}</i>
              <div>
                <div className="hp-top">
                  <b>{step.title}</b>
                  <span className="mono">{step.lag}</span>
                </div>
                <p>{step.what}</p>
                <small>
                  <em className={isHit(states[i]) ? 'hit' : ''}>{step.cause ? 'Cause' : STEP_LABEL[states[i]]}</em> · seen in {SOURCE[step.kind].toLowerCase()} data{step.units ? ` · ${step.units} suspect units here` : ''}
                </small>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function Blast() {
  const top = BLAST.slice(0, 7);
  const max = STATIONS.length - 1;
  return (
    <section className="rs">
      <header className="rs-h">
        <h2>Where a flaw would spread furthest</h2>
      </header>
      <p className="rs-lead">Stations ranked by how much of the plant sits downstream of them. The earlier a station is in the flow, the more it can contaminate.</p>
      <div className="blast">
        {top.map((b) => {
          const def = STATION_BY_ID[b.id];
          return (
            <button key={b.id} onClick={() => selectStation(b.id)}>
              <span className="bl-n">{def.name}<small>Hall {def.hall}</small></span>
              <span className="bl-bar"><i style={{ width: `${(b.stations / max) * 100}%` }} /></span>
              <span className="bl-v mono">{b.stations}<small> stations · {b.halls} halls</small></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

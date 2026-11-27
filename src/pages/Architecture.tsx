// Architecture: how the production system is put together, and the route a
// detected flaw takes through it. Reference design: the prototype itself
// replays simulated data in the browser.

import { useMemo, useState } from 'react';
import { CAMS, ORG, STATIONS, roundedPath } from '../data/plant';
import { EDGES, FLAW_PATH, LANES, NODES, TABLES, type ArchEdge, type ArchNode } from '../data/architecture';
import { SCENARIO_BY_ID } from '../data/scenarios';
import { fmtClock, useSim } from '../sim/store';

const NW = 216;
const NH = 56;
const GAPX = 58;
const RH = 78;
const PADL = 28;
const PADR = 34;
const TOPY = 84;
const W = PADL + LANES.length * NW + (LANES.length - 1) * GAPX + PADR;
const BACKY = TOPY + 5 * RH + NH + 30;
const H = BACKY + 26;

const laneX = (lane: string) => PADL + LANES.findIndex((l) => l.id === lane) * (NW + GAPX);
const BOX = Object.fromEntries(
  NODES.map((n) => {
    const x = laneX(n.lane);
    const y = TOPY + n.row * RH;
    return [n.id, { x, y, cx: x + NW / 2, cy: y + NH / 2 }];
  }),
);
const NODE = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<string, ArchNode>;

// spread several connectors that share one side of a box, and one gap
const outOff: Record<string, number> = {};
const inOff: Record<string, number> = {};
const gapOff: Record<string, number> = {};
{
  const cross = EDGES.filter((e) => !e.kind && NODE[e.from].lane !== NODE[e.to].lane);
  const key = (e: ArchEdge) => `${e.from}>${e.to}`;
  for (const n of NODES) {
    const outs = cross.filter((e) => e.from === n.id).sort((a, b) => BOX[a.to].cy - BOX[b.to].cy);
    outs.forEach((e, i) => (outOff[key(e)] = (i - (outs.length - 1) / 2) * 12));
    const ins = cross.filter((e) => e.to === n.id).sort((a, b) => BOX[a.from].cy - BOX[b.from].cy);
    ins.forEach((e, i) => (inOff[key(e)] = (i - (ins.length - 1) / 2) * 12));
  }
  for (const l of LANES) {
    const bent = cross.filter((e) => NODE[e.from].lane === l.id && Math.abs(BOX[e.from].cy + outOff[key(e)] - BOX[e.to].cy - inOff[key(e)]) > 1);
    // longer vertical runs sit further out so they do not cross the short ones
    bent.sort((a, b) => Math.abs(BOX[a.from].cy - BOX[a.to].cy) - Math.abs(BOX[b.from].cy - BOX[b.to].cy));
    bent.forEach((e, i) => (gapOff[key(e)] = (i - (bent.length - 1) / 2) * 11));
  }
}

function route(e: ArchEdge): string {
  const a = BOX[e.from];
  const b = BOX[e.to];
  const k = `${e.from}>${e.to}`;
  if (NODE[e.from].lane === NODE[e.to].lane) {
    const down = b.y > a.y;
    return `M${a.cx},${down ? a.y + NH : a.y}L${b.cx},${down ? b.y - 5 : b.y + NH + 5}`;
  }
  const y0 = a.cy + (outOff[k] ?? 0);
  const y1 = b.cy + (inOff[k] ?? 0);
  const x0 = a.x + NW;
  const x1 = b.x - 5;
  if (Math.abs(y0 - y1) < 1) return `M${x0},${y0}L${x1},${y1}`;
  const xm = x0 + GAPX / 2 + (gapOff[k] ?? 0);
  return roundedPath([{ x: x0, y: y0 }, { x: xm, y: y0 }, { x: xm, y: y1 }, { x: x1, y: y1 }], 5);
}

const BACK = (() => {
  const a = BOX.writeback;
  const xr = W - 10;
  const xl = 9;
  const targets = ['mes', 'erp', 'crm'].map((id) => BOX[id]);
  const top = Math.min(...targets.map((t) => t.cy));
  return {
    main: roundedPath([{ x: a.x + NW, y: a.cy }, { x: xr, y: a.cy }, { x: xr, y: BACKY }, { x: xl, y: BACKY }, { x: xl, y: top }, { x: targets[0].x - 5, y: top }], 6),
    stubs: targets.slice(1).map((t) => `M${xl},${t.cy}L${t.x - 5},${t.cy}`),
  };
})();

const frame = { x: laneX('ingest') - 16, y: 14, w: laneX('act') + NW + 16 - (laneX('ingest') - 16), h: BACKY - 14 - 12 };

export function Architecture() {
  const [sel, setSel] = useState('gold');
  const incidents = useSim((s) => s.incidents);
  const t = useSim((s) => s.t);
  const node = NODE[sel];

  // follow the most recent flaw through the system
  const flaw = useMemo(() => {
    const list = Object.values(incidents);
    const open = list.find((i) => i.resolvedAt == null);
    const done = list.filter((i) => i.resolvedAt != null).sort((a, b) => b.resolvedAt! - a.resolvedAt!)[0];
    if (open) {
      const upto = Math.min(FLAW_PATH.indexOf('app'), Math.floor((t - open.start) / 1.3));
      return { sc: SCENARIO_BY_ID[open.id], upto, approved: false };
    }
    if (done && t - done.resolvedAt! < 40) return { sc: SCENARIO_BY_ID[done.id], upto: FLAW_PATH.length - 1, approved: true };
    return null;
  }, [incidents, t]);

  const lit = new Set(flaw ? FLAW_PATH.slice(0, flaw.upto + 1) : []);
  const litEdge = (e: ArchEdge) => {
    if (!flaw) return false;
    const i = FLAW_PATH.indexOf(e.from);
    return i >= 0 && FLAW_PATH[i + 1] === e.to && i + 1 <= flaw.upto;
  };
  const head = flaw ? NODE[FLAW_PATH[flaw.upto]] : null;

  return (
    <main className="page arch-page">
      <header className="pg-head">
        <div className="pg-title">
          <h1>Architecture</h1>
          <p>
            Inspektor runs inside the manufacturer’s own Databricks workspace. Cameras and existing systems feed one governed lakehouse; a graph of every unit, lot and station lets a flaw be traced forward to what it will touch and back to what caused it.
          </p>
        </div>
        <Live />
      </header>

      <div className="arch-body">
        <section className="arch-fig">
          <div className={`arch-follow ${flaw ? (flaw.approved ? 'ok' : 'on') : ''}`}>
            {flaw ? (
              flaw.approved ? (
                <><b className="mono">{flaw.sc.code}</b> approved. Holds and notices written back to MES, ERP and CRM.</>
              ) : (
                <><b className="mono">{flaw.sc.code}</b> {flaw.sc.short} is at <b>{head!.name}</b>{flaw.upto === FLAW_PATH.indexOf('app') ? ', waiting for a person to approve the actions.' : '.'}</>
              )
            ) : (
              <>No flaw in the system. Start one from <b>Scenarios</b> and watch it move through these boxes.</>
            )}
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="arch-svg">
            <defs>
              <marker id="ah" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.5L7.5 4 0 7.5z" className="ah" /></marker>
              <marker id="ah-lit" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.5L7.5 4 0 7.5z" className="ah lit" /></marker>
              <marker id="ah-ok" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.5L7.5 4 0 7.5z" className="ah ok" /></marker>
            </defs>

            <rect x={frame.x} y={frame.y} width={frame.w} height={frame.h} className="a-frame" />
            <text x={frame.x + frame.w - 10} y={frame.y + 16} textAnchor="end" className="a-frame-l">Customer’s Databricks workspace · Unity Catalog {ORG.catalog}</text>
            <text x={PADL} y={frame.y + 16} className="a-frame-l">Plant network</text>

            {LANES.map((l) => (
              <g key={l.id}>
                <text x={laneX(l.id)} y={TOPY - 30} className="a-lane">{l.title}</text>
                <text x={laneX(l.id)} y={TOPY - 15} className="a-lane-sub">{l.sub}</text>
              </g>
            ))}

            {EDGES.filter((e) => !e.kind).map((e) => {
              const on = litEdge(e);
              return <path key={`${e.from}${e.to}`} d={route(e)} className={`a-edge ${on ? 'lit' : ''}`} markerEnd={`url(#${on ? 'ah-lit' : 'ah'})`} />;
            })}
            <g className={`a-back ${flaw?.approved ? 'ok' : ''}`}>
              <path d={BACK.main} markerEnd={`url(#${flaw?.approved ? 'ah-ok' : 'ah'})`} />
              {BACK.stubs.map((d) => <path key={d} d={d} markerEnd={`url(#${flaw?.approved ? 'ah-ok' : 'ah'})`} />)}
              <text x={W / 2} y={BACKY + 16} textAnchor="middle">approved decisions return to the systems of record</text>
            </g>

            {NODES.map((n) => {
              const b = BOX[n.id];
              const on = lit.has(n.id);
              const isHead = head?.id === n.id && !flaw?.approved;
              return (
                <g key={n.id} className={`a-node ${sel === n.id ? 'sel' : ''} ${on ? (flaw?.approved ? 'done' : 'lit') : ''} ${n.id === 'mlflow' ? 'watch' : ''}`} transform={`translate(${b.x},${b.y})`} onClick={() => setSel(n.id)}>
                  <rect width={NW} height={NH} className="a-box" />
                  {on && <rect width={4} height={NH} className="a-flag" />}
                  <text x={13} y={23} className="a-name">{n.name}</text>
                  <text x={13} y={41} className="a-line">{n.line}</text>
                  {isHead && <circle cx={NW - 13} cy={15} r={4} className="a-head" />}
                </g>
              );
            })}
          </svg>
        </section>

        <aside className="arch-detail">
          <div className="ad-lane">{LANES.find((l) => l.id === node.lane)!.title}</div>
          <h2>{node.name}</h2>
          <p className="ad-role">{node.role}</p>
          <dl>
            <dt>Runs on</dt>
            <dd>{node.tech}</dd>
            {node.reads && (
              <>
                <dt>Reads</dt>
                <dd className="mono">{node.reads.join(' · ')}</dd>
              </>
            )}
            {node.writes && (
              <>
                <dt>Writes</dt>
                <dd className="mono">{node.writes.join(' · ')}</dd>
              </>
            )}
            {node.figure && (
              <>
                <dt>Typical</dt>
                <dd>{node.figure}</dd>
              </>
            )}
          </dl>
          <p className="ad-hint">Select any box for its role.</p>
        </aside>
      </div>

      <div className="arch-lower">
        <section>
          <header className="sec-h"><h3>What the lakehouse holds</h3><span className="mono">{ORG.catalog}</span></header>
          <table className="tbl">
            <thead><tr><th>Layer</th><th>Table</th><th>One row is</th><th>Fresh within</th></tr></thead>
            <tbody>
              {TABLES.map((r) => (
                <tr key={r.name} className={r.name === 'genealogy_edges' || r.name === 'ripple_paths' ? 'key' : ''}>
                  <td><i className={`ly ly-${r.layer}`} />{r.layer}</td>
                  <td className="mono">{r.name}</td>
                  <td>{r.grain}</td>
                  <td className="mono">{r.fresh}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <Tail />
      </div>
      <p className="arch-foot">Reference design for production. This prototype replays simulated data in the browser; no backend is connected.</p>
    </main>
  );
}

function Live() {
  const open = useSim((s) => Object.values(s.incidents).filter((i) => i.resolvedAt == null).length);
  const breaches = useSim((s) => STATIONS.filter((d) => s.st[d.id].status === 'alert').length);
  const tick = useSim((s) => Math.floor(s.t / 2));
  const clips = CAMS.length * 15 + ((tick * 7) % 9) - 4;
  const events = CAMS.length * 15 + STATIONS.length * 60 + ((tick * 37) % 61) - 30;
  const lat = 40 + ((tick * 5) % 7) + breaches * 2;
  return (
    <dl className="pg-figs">
      <div><dd>{CAMS.length}<small>/{CAMS.length}</small></dd><dt>cameras online</dt></div>
      <div><dd>{clips}</dd><dt>clips scored / min</dt></div>
      <div><dd>{events.toLocaleString('sv-SE')}</dd><dt>events landed / min</dt></div>
      <div><dd>{lat}<small> ms</small></dd><dt>clip to verdict</dt></div>
      <div className={open ? 'bad' : ''}><dd>{open}</dd><dt>open cases</dt></div>
    </dl>
  );
}

function Tail() {
  const log = useSim((s) => s.log);
  return (
    <section className="tail">
      <header className="sec-h"><h3>Live tail</h3><span className="mono">vision.inference_events</span></header>
      <div className="tail-h mono"><span>time</span><span>camera</span><span>verdict</span><span>conf</span><span>error</span><span>ms</span></div>
      <div className="tail-list mono">
        {log.slice(-13).reverse().map((l) => (
          <div key={l.id} className={`trow l-${l.level}`}>
            <span>{fmtClock(l.clock, true)}</span>
            <span>{l.cam}</span>
            <span className="v">{l.cls}</span>
            <span>{l.conf.toFixed(3)}</span>
            <span>{l.surprise.toFixed(2)}</span>
            <span>{l.ms}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

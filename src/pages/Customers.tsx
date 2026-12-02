// Customers: what customers write, and the part of the line it points at.
//
// Three panes, like a mail client that knows the plant. On the left the inbox: every customer mail,
// some of which opened a support case. In the middle the one that is open: who wrote it, the
// station it points at, the pump it is about, the mail itself, in English too if it was not, and a
// reply. On the right the plant: where the mail lands, which stations customers point at most, and
// for the one in question what could change there.
//
// Databricks AI has read each text as it arrived (server/pipeline/feedback_read.sql). A new mail
// can be written in and is read while you watch: its station first, then its translation and a
// reply in the customer's own language. On the Databricks App the inbox comes from the SQL
// warehouse; elsewhere the page shows a saved copy of the same result.

import { useEffect, useMemo, useState } from 'react';
import { HALLS, HALL_BY_ID, LINKS, SITE_RECT, STATIONS, STATION_BY_ID, linkPoints, roundedPath, worldPos, type StationDef } from '../data/plant';
import { METHOD_BY_ID, suggest } from '../data/policy';
import { snapshotFeedback, stationOfStep, stepOf, type Feedback, type FeedbackSet } from '../data/feedback';
import { QUERY_SQL, onDatabricks } from '../agent/dbx';
import { cachedFeedback, draftReply, loadFeedback, readMail } from '../agent/feedback';
import { selectStation } from '../map/dynamic';
import { fmtSEK } from '../sim/money';
import { thrOf, usePolicy } from '../sim/policy';
import { useLiveAssumptions } from '../sim/planLive';
import { incidentForStation, useSim } from '../sim/store';
import { useUI } from '../sim/ui';
import { nextCheck } from '../video/MethodViews';

const PIPELINE = import.meta.glob('/server/pipeline/feedback_*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const pipeline = (name: string) => (PIPELINE[`/server/pipeline/${name}.sql`] ?? '').trim();
const SQL_SHOWN = [
  ['-- 1. As each case or mail arrives · server/pipeline/feedback_read.sql', pipeline('feedback_read')],
  ['-- 2. What customers say, per step · server/pipeline/feedback_steps.sql', pipeline('feedback_steps')],
  ['-- 3. A new mail, read while you watch · server/queries/feedback_read_one.sql', QUERY_SQL.feedback_read_one],
  ['-- 4. Its translation and a draft reply · server/queries/feedback_reply_one.sql', QUERY_SQL.feedback_reply_one],
  ['-- 5. What this page asks for · server/queries/feedback_to_line.sql', QUERY_SQL.feedback_to_line],
].map(([title, sql]) => `${title}\n${sql}`).join('\n\n\n');

/** Mails written in during this visit, and the replies drafted. Kept outside the page, so they survive a look at another tab. */
let typed: Feedback[] = [];
let typedN = 0;
interface Draft {
  text: string;
  /** Written by Databricks for this mail, rather than the fixed reply used off Databricks. */
  written: boolean;
}
let drafts: Record<string, Draft | null> = {}; // null: being written

/** Mails a customer could send today, short enough to be typed in while the room watches. */
export const EXAMPLES = [
  { label: 'German', text: 'Guten Tag,\nunsere neue PMP-400 vibriert bei voller Drehzahl so stark, dass die ganze Rohrleitung mitzittert. Fundament und Lager haben wir geprüft. Was können wir tun?\n\nMarkus Brandt, Hansa Gebäudetechnik' },
  { label: 'Swedish', text: 'Hej,\nvår nya PMP-300 läcker vid axeltätningen efter bara två veckor, och det står vatten på golvet varje morgon. Kan ni skicka en tekniker?\n\nKarin Holmgren, Bergslagen Fjärrvärme' },
  { label: 'Norwegian', text: 'Hei,\nlakken flasser av pumpehuset på vår PMP-200 etter bare tre uker, og det ruster under. Pumpen står innendørs. Kan dere ordne dette?\n\nOla Myklebust, Nordfjord Fjernvarme' },
  { label: 'English', text: 'Hi,\nthe PMP-200 for our chiller job arrived today in a crushed carton, and the terminal box cover is cracked. We cannot install it like this. Please send a replacement.\n\nJim Halvorsen, Cascade Mechanical' },
];
const LANG_CODE: Record<string, string> = { swedish: 'SV', english: 'EN', german: 'DE', finnish: 'FI', norwegian: 'NO', danish: 'DA' };
const LANG_NAME: Record<string, string> = { SV: 'Swedish', EN: 'English', DE: 'German', FI: 'Finnish', NO: 'Norwegian', DA: 'Danish' };

interface Group {
  step: string;
  def: StationDef | null;
  items: Feedback[];
  cost: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
const kr = (n: number) => Math.round(n).toLocaleString('sv-SE');
const from = (f: Feedback) => f.customer ?? (f.source === 'new' ? 'New mail' : 'Support desk');
/** A mail's paragraphs. Lines inside one (a greeting, a signature) stay on their own lines. */
const paragraphs = (text: string) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
/** A mail with no subject line goes by its first sentence, after the greeting. */
const opening = (text: string) => {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const greeted = lines.length > 1 && lines[0].length < 40 && /[,!]$/.test(lines[0]);
  return greeted ? lines[1][0].toUpperCase() + lines[1].slice(1) : lines[0] ?? '';
};
const title = (f: Feedback) => f.subject ?? opening(f.source === 'new' ? f.text : f.en);
/** A pump shows its ship date when the mail came a few days or more after it. */
const DAY = 86_400_000;
const shippedBefore = (f: Feedback) => (f.shipped && f.at - f.shipped >= 3 * DAY ? f.shipped : null);
const stationName = (step: string) => STATION_BY_ID[stationOfStep(step) ?? '']?.name ?? step;

export function Customers() {
  const live = onDatabricks();
  const [set, setSet] = useState<FeedbackSet | null>(cachedFeedback);
  const [showSql, setShowSql] = useState(false);
  const [extra, setExtra] = useState(typed);
  const [replies, setReplies] = useState(drafts);
  /** The mail that is open, the station the inbox is narrowed to, and whether a new mail is being written. */
  const [open, setOpen] = useState<string | null>(null);
  const [only, setOnly] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  /** The step a new mail has just landed on. */
  const [landed, setLanded] = useState<string | null>(null);
  const incidents = useSim((s) => s.incidents);

  useEffect(() => {
    if (set) return;
    let on = true;
    loadFeedback()
      .then((s) => on && setSet(s))
      .catch(() => on && setSet(snapshotFeedback()));
    return () => {
      on = false;
    };
  }, [set]);

  useEffect(() => {
    if (!landed) return;
    const t = setTimeout(() => setLanded(null), 2600);
    return () => clearTimeout(t);
  }, [landed]);

  const reply = (f: Feedback) => {
    if (drafts[f.id] !== undefined) return;
    drafts = { ...drafts, [f.id]: null };
    setReplies(drafts);
    void draftReply(f.text, f.source === 'new' ? undefined : f.id).then((r) => {
      drafts = { ...drafts, [f.id]: { text: r.reply, written: r.written } };
      setReplies(drafts);
      if (f.source === 'new') {
        typed = typed.map((x) => (x.id === f.id ? { ...x, en: r.english || x.text } : x));
        setExtra(typed);
      }
    });
  };

  /** A new mail: in the inbox and open at once, then its station, then its translation and reply. */
  const send = (text: string) => {
    const mail: Feedback = { id: `NEW-${++typedN}`, source: 'new', at: Date.now(), lang: '', text, en: text, step: '', station: null, cost: 0 };
    typed = [mail, ...typed];
    setExtra(typed);
    setWriting(false);
    setOnly(null);
    setOpen(mail.id);
    void readMail(text).then((r) => {
      typed = typed.map((x) => (x.id === mail.id ? { ...x, lang: LANG_CODE[r.language.toLowerCase()] ?? '', step: r.step, station: stationOfStep(r.step), ms: r.ms, via: r.via } : x));
      setExtra(typed);
      setLanded(r.step);
    });
    reply(mail);
  };

  const items = useMemo(() => [...extra, ...(set?.items ?? [])], [extra, set]);
  const groups = useMemo(() => {
    const by = new Map<string, Group>();
    for (const f of items) {
      if (!f.step) continue; // still being read
      let g = by.get(f.step);
      if (!g) by.set(f.step, (g = { step: f.step, def: f.station ? STATION_BY_ID[f.station] : null, items: [], cost: 0 }));
      g.items.push(f);
      g.cost += f.cost;
    }
    return [...by.values()].sort((a, b) => b.items.length - a.items.length || b.cost - a.cost);
  }, [items]);

  const shown = only ? items.filter((f) => f.step === only) : items;
  const mail = items.find((f) => f.id === open) ?? null;
  // the station in question: the one the inbox is narrowed to, else the open mail's, else the one most mails point at
  const focus = only ?? (mail?.step || null) ?? groups[0]?.step ?? null;
  const group = groups.find((g) => g.step === focus) ?? null;
  const langs = new Set(items.map((f) => f.lang).filter(Boolean));
  const most = groups[0]?.items.length ?? 1;
  const narrow = (step: string) => {
    setOnly(only === step ? null : step);
    setWriting(false);
  };

  return (
    <main className="page cust-page">
      <header className="pg-head">
        <div className="pg-title cu-title">
          <h1>Customers</h1>
          <button className="cu-by" onClick={() => setShowSql((v) => !v)} title={showSql ? 'Hide the SQL' : 'Show the SQL behind this page'}>Powered by Databricks</button>
        </div>
        <dl className="pg-figs">
          <div><dt>Mails and cases</dt><dd className="mono">{set ? items.length : '…'}</dd></div>
          <div><dt>Stations pointed at</dt><dd className="mono">{set ? groups.filter((g) => g.def).length : '…'}</dd></div>
          <div><dt>Languages</dt><dd className="mono">{set ? langs.size : '…'}</dd></div>
          <div><dt>Warranty cost</dt><dd className="mono">{set ? fmtSEK(items.reduce((a, f) => a + f.cost, 0)) : '…'}<small> SEK</small></dd></div>
        </dl>
      </header>
      {showSql && <pre className="spec-sql mono cu-sql">{set?.source === 'snapshot' ? `-- Shown here from a saved copy of this result.\n\n${SQL_SHOWN}` : SQL_SHOWN}</pre>}

      <div className="cu-body">
        <section className="cu-inbox">
          <div className="cu-bar">
            <h2>{only ? stationName(only) : 'Inbox'}</h2>
            <span>{shown.length}</span>
            {only && <button className="cu-a" onClick={() => setOnly(null)}>All mail</button>}
            <button className="btn line sm" data-tour="new-mail" onClick={() => setWriting(true)}>New mail</button>
          </div>
          <ul className="cu-rows">
            {!set && <li className="cu-empty">Loading…</li>}
            {shown.map((f) => (
              <Row key={f.id} f={f} on={!writing && open === f.id} flagged={!!f.station && !!incidentForStation(f.station, incidents)} onOpen={() => { setOpen(f.id); setWriting(false); }} />
            ))}
          </ul>
        </section>

        <section className="cu-pane">
          {writing ? (
            <Compose live={live} onSend={send} onCancel={() => setWriting(false)} />
          ) : mail ? (
            <Reading f={mail} reply={replies[mail.id]} onReply={() => reply(mail)} />
          ) : (
            <div className="cu-none">
              <p>Open a mail to read it, or write a new one to see it placed on the line.</p>
              <button className="btn solid" onClick={() => setWriting(true)}>New mail</button>
            </div>
          )}
        </section>

        <section className="cu-line">
          <LineMap groups={groups} focus={focus} landed={landed} onPick={narrow} />
          <table className="cu-rank">
            <thead>
              <tr><th>Station</th><th className="num">Mails</th><th /><th className="num">Cost, SEK</th></tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const bad = !!g.def && !!incidentForStation(g.def.id, incidents);
                return (
                  <tr key={g.step} className={`${focus === g.step ? 'on' : ''} ${bad ? 'bad' : ''} ${landed === g.step ? 'landed' : ''}`} onClick={() => narrow(g.step)}>
                    <td>{g.def?.name ?? g.step}</td>
                    <td className="num">{g.items.length}</td>
                    <td className="cu-rank-bar"><i style={{ width: `${Math.max(2, (g.items.length / most) * 100)}%` }} /></td>
                    <td className="num">{g.cost > 0 ? kr(g.cost) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {group && <Station g={group} say={set?.say[group.step]} />}
        </section>
      </div>
    </main>
  );
}

function Row({ f, on, flagged, onOpen }: { f: Feedback; on: boolean; flagged: boolean; onOpen: () => void }) {
  const fresh = f.source === 'new';
  return (
    <li
      className={`cu-row ${on ? 'on' : ''} ${fresh ? 'new' : ''}`} role="button" tabIndex={0} onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="cu-row-top">
        <b>{from(f)}</b>
        <time>{fresh ? 'now' : day(f.at)}</time>
      </div>
      <div className="cu-row-sub">{title(f)}</div>
      <div className="cu-row-at">
        {flagged && <i className="cu-flag" title="An incident is open at this station" />}
        {f.step ? stationName(f.step) : 'Reading…'}
      </div>
    </li>
  );
}

function Compose({ live, onSend, onCancel }: { live: boolean; onSend: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState('');
  const go = () => {
    const t = text.trim();
    if (t) onSend(t);
  };
  return (
    <div className="cu-write">
      <h2>New mail</h2>
      <p className="cu-meta">What a customer wrote, in any language.</p>
      <textarea
        autoFocus value={text} rows={6} placeholder="Type or paste the mail"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) go();
        }}
      />
      <div className="cu-write-foot">
        <span>Examples</span>
        {EXAMPLES.map((e) => <button key={e.label} className="cu-a" onClick={() => setText(e.text)}>{e.label}</button>)}
        <button className="btn line" onClick={onCancel}>Cancel</button>
        <button className="btn solid" data-tour="send-mail" disabled={!text.trim()} onClick={go}>{live ? 'Read with Databricks' : 'Read it'}</button>
      </div>
    </div>
  );
}

function Reading({ f, reply, onReply }: { f: Feedback; reply: Draft | null | undefined; onReply: () => void }) {
  const incidents = useSim((s) => s.incidents);
  const def = f.station ? STATION_BY_ID[f.station] : null;
  const sc = def ? incidentForStation(def.id, incidents) : null;
  const fresh = f.source === 'new';
  const lang = LANG_NAME[f.lang] ?? '';
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(reply?.text ?? '').catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const who = f.sender ? [f.sender, f.customer].filter(Boolean).join(', ') : from(f);
  const meta = fresh ? ['Just now', lang] : [who, `${f.channel ?? 'support desk'}, ${day(f.at)}`, lang, f.source === 'support case' ? `case ${f.id}` : f.id];
  const shipped = shippedBefore(f);
  return (
    <article className="cu-read">
      <header>
        <h2>{f.subject ?? (fresh ? 'New mail' : `Support case ${f.id}`)}</h2>
        <p className="cu-meta">{meta.filter(Boolean).join(' · ')}</p>
      </header>

      {/* what the reading found, above the mail, so it shows however long the mail is */}
      <dl className="cu-facts">
        <div>
          <dt>Points at</dt>
          <dd>
            {!f.step ? (
              <span className="cu-busy">Reading…</span>
            ) : def ? (
              <>
                <button className="cu-a strong" onClick={() => selectStation(def.id)}>{def.name}</button>
                <span className="cu-dim"> · Hall {def.hall}, {HALL_BY_ID[def.hall].name} · {f.step}</span>
              </>
            ) : (
              f.step
            )}
            {fresh && f.step && <span className="cu-dim"> · {f.via === 'databricks' ? `read in ${((f.ms ?? 0) / 1000).toFixed(1)} s` : 'read offline by keyword rules'}</span>}
          </dd>
        </div>
        {sc && (
          <div>
            <dt>Known issue</dt>
            <dd>
              <button className="cu-a bad" onClick={() => useUI.getState().investigate(sc.id)}>{sc.code}</button>
              <span> is open at this station: {sc.rootCause.title}</span>
            </dd>
          </div>
        )}
        {f.serial && (
          <div>
            <dt>Pump</dt>
            <dd>
              {f.product && <><b>{f.product}</b> · </>}
              {f.serial}
              {shipped && <span className="cu-dim"> · shipped {day(shipped)}</span>}
              {f.step === 'shaft seal pressing' && f.lot && <span className="cu-dim"> · seal lot {f.lot}{f.supplier ? ` from ${f.supplier}` : ''}</span>}
            </dd>
          </div>
        )}
        {f.cost > 0 && (
          <div>
            <dt>Warranty cost</dt>
            <dd>SEK {kr(f.cost)}</dd>
          </div>
        )}
      </dl>

      <div className="cu-text">
        {paragraphs(f.text).map((p, i) => <p key={i}>{p}</p>)}
        {f.en !== f.text && (
          <div className="cu-en">
            <span>In English</span>
            {paragraphs(f.en).map((p, i) => <p key={i}>{p}</p>)}
          </div>
        )}
      </div>

      <section className="cu-reply">
        <header>
          <h3>Reply{reply?.written && lang ? ` in ${lang}` : ''}</h3>
          {reply && <button className="btn line sm" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>}
        </header>
        {reply ? (
          <>
            <p data-tour="reply">{reply.text}</p>
            {!reply.written && <p className="cu-meta">A fixed reply, used offline. On Databricks it is written for this mail, in the customer's language.</p>}
          </>
        ) : reply === null ? (
          <p className="cu-busy">Writing a reply{lang ? ` in ${lang}` : ''}…</p>
        ) : (
          <button className="btn line" onClick={onReply}>Draft a reply{lang ? ` in ${lang}` : ''}</button>
        )}
      </section>
    </article>
  );
}

/** The station in question: what customers say about it, what watches it today, and where to start. */
function Station({ g, say }: { g: Group; say?: string }) {
  const plan = usePolicy((s) => s.plan);
  const assumptions = useLiveAssumptions(); // the same reading of the line the plan page suggests from
  const thr = usePolicy((s) => (g.def ? thrOf(g.def.id, s) : 0));
  const incidents = useSim((s) => s.incidents);
  const def = g.def;
  const sc = def ? incidentForStation(def.id, incidents) : null;
  const method = def ? plan[def.id]?.method ?? 'none' : 'none';
  const next = def ? nextCheck(def.id, plan) : null;
  const better = def ? suggest(def, assumptions).method : method;
  // who supplied the seal in these pumps: only the seal step is about the seal
  const suppliers = new Map<string, number>();
  let traced = 0;
  if (g.step === 'shaft seal pressing') {
    for (const f of g.items) {
      if (!f.supplier) continue;
      traced++;
      suppliers.set(f.supplier, (suppliers.get(f.supplier) ?? 0) + 1);
    }
  }
  const top = [...suppliers.entries()].sort((a, b) => b[1] - a[1])[0];
  return (
    <div className="cu-st">
      <h2>{def?.name ?? g.step}</h2>
      <p className="cu-meta">{def ? `Hall ${def.hall}, ${HALL_BY_ID[def.hall].name} · ${g.items.length} ${g.items.length === 1 ? 'mail' : 'mails'}` : 'No station on the plant model for this step'}</p>
      {say && <p className="cu-say">{say}</p>}
      <dl className="cu-facts">
        {sc && (
          <div>
            <dt>Open incident</dt>
            <dd><button className="cu-a bad" onClick={() => useUI.getState().investigate(sc.id)}>{sc.code}</button> {sc.rootCause.title}</dd>
          </div>
        )}
        {top && (
          <div>
            <dt>Traced by serial</dt>
            <dd>{top[1]} of {traced} of these pumps carry a seal from {top[0]}</dd>
          </div>
        )}
        {def && (
          <div>
            <dt>Watched today</dt>
            <dd>
              {METHOD_BY_ID[method].label}{method !== 'none' && `, alert below ${thr.toFixed(2)}`}
              {next && `. Next checked at ${next.def.name}`}
              {better !== method && `. The inspection plan suggests a ${METHOD_BY_ID[better].label.toLowerCase()} here`}.
            </dd>
          </div>
        )}
        <div>
          <dt>Where to start</dt>
          <dd>{stepOf(g.step)?.improve ?? 'Read these mails with the line owner: no step of the plant model matches them.'}</dd>
        </div>
      </dl>
      {def && (
        <div className="cu-st-go">
          <button className="btn line sm" onClick={() => selectStation(def.id)}>Open the station</button>
          <button className="btn line sm" onClick={() => useUI.getState().setPage('plan')}>Inspection plan</button>
        </div>
      )}
    </div>
  );
}

/** The plant, small: the halls, the lines between them, and a square on each station customers point at. */
function LineMap({ groups, focus, landed, onPick }: { groups: Group[]; focus: string | null; landed: string | null; onPick: (s: string) => void }) {
  const incidents = useSim((s) => s.incidents);
  // the one in question is drawn last, so its name is not covered by a neighbour
  const front = (g: Group) => Number(g.step === focus || g.step === landed);
  const pinned = groups.filter((g) => g.def).sort((a, b) => front(a) - front(b));
  const s = SITE_RECT;
  return (
    <svg className="cu-map" viewBox={`${s.x} ${s.y} ${s.w} ${s.h}`} preserveAspectRatio="xMidYMid meet">
      {LINKS.map((l) => <path key={l.id} d={roundedPath(linkPoints(l), 20)} className="cu-link" />)}
      {HALLS.map((h) => (
        <g key={h.id}>
          <rect x={h.x} y={h.y} width={h.w} height={h.h} className="cu-hall" />
          <text x={h.x + 22} y={h.y + 58} className="cu-hall-n">{h.short}</text>
        </g>
      ))}
      {STATIONS.map((d) => {
        const p = worldPos(d.id);
        return <rect key={d.id} x={p.x - 9} y={p.y - 9} width={18} height={18} className="cu-dot" />;
      })}
      {pinned.map((g) => {
        const def = g.def!;
        const p = worldPos(def.id);
        const n = g.items.length;
        const side = 70 + 20 * Math.sqrt(n);
        const bad = !!incidentForStation(def.id, incidents);
        return (
          <g key={g.step} className={`cu-pin ${focus === g.step ? 'on' : ''} ${bad ? 'bad' : ''} ${landed === g.step ? 'landed' : ''}`} onClick={() => onPick(g.step)}>
            {landed === g.step && <rect x={p.x - side / 2} y={p.y - side / 2} width={side} height={side} className="cu-ring" />}
            <rect x={p.x - side / 2} y={p.y - side / 2} width={side} height={side} className="cu-sq" />
            <text x={p.x} y={p.y} dy="0.36em" textAnchor="middle" className="cu-pin-n" style={{ fontSize: side * 0.5 }}>{n}</text>
            <text x={p.x} y={p.y - side / 2 - 16} textAnchor="middle" className="cu-pin-name">{def.name}</text>
          </g>
        );
      })}
    </svg>
  );
}

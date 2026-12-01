// The demo: the whole story, told by the app itself.
//
// Started from the Scenarios panel (or with ?demo in the address), it drives the real app through
// the seal incident from start to finish: the problem, what late costs, the lot arriving and being
// caught at the press, how far it got, the case file with its evidence run on the warehouse, the
// customer's side with a new mail read live, the approval, and what it saved. Nothing here is a
// recording. The director below presses the same buttons a presenter would, and waits for the
// same things: the station to breach, a query to come back, a reply to be written.
//
// The presenter keeps control: Space holds it, → moves on (and is the approval, when the demo is
// waiting for one), Esc leaves it. The one thing the demo never does by itself is approve.
//
// A scenario can have a walk of its own, started from its Start button. The seal flaw's walk is
// about one thing: how a problem at one check and one machine travels into the rest of the plant,
// and how it is fixed from the Ripple page. A walk is the presenter's: it puts nothing on top of the
// app and never moves on by itself. → brings up the next picture, ← the one before, Esc leaves.

import { create } from 'zustand';
import { onDatabricks } from '../agent/dbx';
import { loadFeedback } from '../agent/feedback';
import { camera } from '../map/camera';
import { selectStation } from '../map/dynamic';
import { EXAMPLES } from '../pages/Customers';
import { usePolicy } from '../sim/policy';
import { useSim } from '../sim/store';
import { useUI } from '../sim/ui';

export type Card = 'title' | 'ladder' | 'end' | null;
/** What is played: the whole demo, or one scenario's walk. */
export type Script = 'demo' | { walk: string };

interface TourState {
  on: boolean;
  /** A scenario's walk is playing: no caption, and only the arrow keys move it. */
  walk: boolean;
  paused: boolean;
  /** Which step is playing, of how many, and the chapter it belongs to. */
  step: number;
  steps: number;
  chapter: string;
  /** The chapters of what is playing, in order, for the marks along the caption. */
  chapters: string[];
  /** The line under the picture. */
  say: string;
  /** A full-screen card over the app, and how much of it has been revealed. */
  card: Card;
  stage: number;
  /** What Databricks is doing in this step, for the panel in the corner. */
  dbx: string | null;
  /** The demo is waiting for the presenter to approve. */
  awaiting: boolean;
  /** When this run began: the Databricks calls since then are its own. */
  startedAt: number;
  start: (script?: Script) => void;
  stop: () => void;
  next: () => void;
  /** A walk only: the picture before this one. */
  back: () => void;
  toggle: () => void;
}

class Stopped extends Error {}

let run = 0; // which run is live; a step from an earlier run stops at its next wait
let skip = false; // the presenter pressed →: the step finishes without its pauses
const TICK = 60;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function wait(gen: number, ms: number) {
  for (let left = ms; left > 0; ) {
    await sleep(TICK);
    if (gen !== run) throw new Stopped();
    if (skip) return;
    if (!useTour.getState().paused) left -= TICK;
  }
}
/** Waits for something in the app to happen, for at most `ms`. Says whether it did. */
async function until(gen: number, cond: () => boolean, ms: number) {
  for (let left = ms; left > 0; ) {
    if (cond()) return true;
    await sleep(TICK);
    if (gen !== run) throw new Stopped();
    if (skip) return cond();
    if (!useTour.getState().paused) left -= TICK;
  }
  return cond();
}

const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);
const show = (el: Element | null | undefined, block: ScrollLogicalPosition = 'center') => el?.scrollIntoView({ behavior: 'smooth', block });
const button = (root: ParentNode | null, text: RegExp) => [...(root?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((b) => text.test(b.textContent ?? ''));
/** Types into a field the way a person would, so React hears every key. */
async function type(gen: number, el: HTMLTextAreaElement, text: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  for (let i = 1; i <= text.length; i++) {
    set.call(el, text.slice(0, i));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    if (!skip) await wait(gen, 26);
  }
}

interface Ctx {
  say: (text: string) => void;
  dbx: (text: string | null) => void;
  card: (card: Card, stage?: number) => void;
  wait: (ms: number) => Promise<void>;
  until: (cond: () => boolean, ms: number) => Promise<boolean>;
  type: (el: HTMLTextAreaElement, text: string) => Promise<void>;
}

interface Step {
  chapter: string;
  run: (c: Ctx) => Promise<void>;
}

const seal = () => useSim.getState().st.D2;

/** The approve button, while there is still something to approve: the case file's, or the one on the Ripple page. */
export const approveButton = () => button(q('.casefile .approve'), /^Approve/) ?? q<HTMLButtonElement>('[data-tour="ripple-fix"]:not(:disabled)');

const STEPS: Step[] = [
  {
    chapter: 'The problem',
    run: async (c) => {
      c.card('title', 0);
      for (let i = 1; i <= 5; i++) {
        await c.wait(i === 1 ? 500 : 1500);
        c.card('title', i);
      }
      await c.wait(3200);
    },
  },
  {
    chapter: 'The problem',
    run: async (c) => {
      c.card(null);
      c.say('Every manufacturer already has the data: production, machines, quality records, customer support. Inspektor puts all of it on one live map, from the suppliers to the customers.');
      camera.fitChain(1500);
      await c.wait(5200);
      camera.fitPlant(1600);
      await c.wait(4600);
    },
  },
  {
    chapter: 'What late costs',
    run: async (c) => {
      // the lot is loaded now, so the press is drifting by the time the hall comes into view
      useSim.getState().trigger('seal');
      c.say('Late is what makes it expensive. The same flaw costs 9 kronor a seal to stop at the dock, and 1,800 in the field.');
      c.card('ladder', 0);
      for (let i = 1; i <= 5; i++) {
        await c.wait(i === 1 ? 400 : 1500);
        c.card('ladder', i);
      }
      await c.wait(4200);
    },
  },
  {
    chapter: 'Catch it early',
    run: async (c) => {
      c.card(null);
      c.say('Today the next lot from that supplier reaches Seal Press S3. Every machine in the hall is watched live, at the pace of the line.');
      camera.fitHall('D', 1500);
      await c.wait(6000);
      if (seal().status !== 'alert') {
        c.say('The press is still inside its limit. The trend says it will not stay there: a breach is predicted before it happens.');
        await c.wait(4500);
        await c.until(() => seal().status === 'alert', 20000);
      }
      c.say('Nine minutes after the lot is loaded, the camera sees seals going in off-axis. The press itself reads normal, so it is the material. Caught here, this lot costs 13 thousand kronor to contain.');
      selectStation('D2');
      await c.wait(9500);
    },
  },
  {
    chapter: 'How far it got',
    run: async (c) => {
      const ui = useUI.getState();
      ui.select(null);
      camera.setInset(0);
      ui.setPage('ripple');
      c.say('Nothing looked wrong, so nobody stopped the line. Inspektor follows the flaw through the plant and prices every stop: 412 pumps in the plant, 1,180 already in the field.');
      await c.wait(10500);
    },
  },
  {
    chapter: 'Know why',
    run: async (c) => {
      useUI.getState().investigate('seal');
      c.say('The case file is there when the alert fires: a lot that passed incoming inspection at the edge of tolerance, the press, the leak test, and three weeks of complaints.');
      await c.wait(7500);
      show(q('.casefile .cf-grid'), 'start');
      c.say('Every suspect is ranked. The seal lot comes out at 87 %; the press calibration and the shift change come out clean.');
      await c.wait(6500);
      // the leak-test and the support-case claims: run them where the data is
      const rows = [...document.querySelectorAll<HTMLElement>('.casefile .evt tr')];
      const claims = [rows[1], rows[2]].filter(Boolean);
      show(claims[0], 'center');
      c.say('Every claim names its table, and runs as a query in Databricks. Nobody has to take the figure on trust.');
      c.dbx(onDatabricks() ? 'SQL warehouse: the evidence queries' : null);
      for (const row of claims) (button(row, /Run in Databricks/) ?? button(row, /Show query/))?.click();
      await c.until(() => claims.every((row) => row.querySelector('.ev-t, .ev-meta')), 16000);
      c.dbx(null);
      show(claims[1] ?? claims[0], 'center');
      await c.wait(7500);
    },
  },
  {
    chapter: "The customer's side",
    run: async (c) => {
      const ui = useUI.getState();
      ui.investigate(null);
      // asked for now, so the warehouse's answer is part of this scene
      void loadFeedback(true).catch(() => {});
      ui.setPage('customers');
      c.say('From the customer’s side: Databricks AI has read every mail and support case, in six languages, and tied each one to the station it points at. Seventeen point at the seal press.');
      await c.until(() => !!q('.cu-row'), 12000);
      await c.wait(7000);
      q('[data-tour="new-mail"]')?.click();
      await c.wait(500);
      c.say('A new complaint arrives, in Swedish.');
      const field = q<HTMLTextAreaElement>('.cu-write textarea');
      if (field) await c.type(field, EXAMPLES.find((e) => e.label === 'Swedish')!.text);
      await c.wait(700);
      c.dbx(onDatabricks() ? 'ai_classify: its language and its station' : null);
      q('[data-tour="send-mail"]')?.click();
      const placed = await c.until(() => !!q('.cu-read .cu-a.strong'), 26000);
      c.dbx(null);
      if (placed) {
        c.say('A few seconds later it is on the line, at Seal Press S3, attached to the incident that is already open.');
        await c.wait(4200);
      }
      if (!q('[data-tour="reply"]')) c.dbx(onDatabricks() ? 'ai_gen: its translation and a reply' : null);
      const answered = await c.until(() => !!q('[data-tour="reply"]'), 26000);
      c.dbx(null);
      if (answered) c.say('And it has a reply, written in the customer’s own language. A person reads it and sends it.');
      await c.wait(7500);
    },
  },
  {
    chapter: 'Fix it',
    run: async (c) => {
      useUI.getState().investigate('seal');
      await c.wait(900);
      show(q('.casefile .plan-catch'), 'center');
      c.say('Caught at the press: 13 thousand kronor. Without that one camera it is found at the leak test, for 255 thousand. In the field, 2.1 million.');
      await c.wait(7000);
      show(q('.casefile .approve'), 'center');
      c.say('The actions are filled in from the data: quarantine the lot, re-test 412 pumps, not the whole warehouse, notify six customers. Nothing is sent until a person approves.');
      await c.wait(2500);
      if (approveButton()) {
        useTour.setState({ awaiting: true });
        c.dbx(onDatabricks() ? 'The approval is written to app.approvals' : null);
        const approved = await c.until(() => !!q('.casefile .approved'), 45000);
        useTour.setState({ awaiting: false });
        if (approved) {
          c.say(onDatabricks() ? 'Approved, and written to their workspace with a name on it. Seal Press S3 is recovering.' : 'Approved. Seal Press S3 is recovering. On Databricks the approval is written to the workspace, signed by the person who gave it.');
          await c.wait(6500);
        }
      }
      c.dbx(null);
    },
  },
  {
    chapter: 'What it saved',
    run: async (c) => {
      const ui = useUI.getState();
      ui.investigate(null);
      ui.setPage('plant');
      camera.fitPlant(1500);
      c.say('The same plant, a few minutes later. The press recovers, and the 2.38 million kronor at risk is contained.');
      await c.wait(7500);
      c.say('');
      c.card('end', 0);
      for (let i = 1; i <= 3; i++) {
        await c.wait(900);
        c.card('end', i);
      }
    },
  },
];

// ---------------------------------------------------------------------------
// The seal flaw's own walk: one check, one machine, the rest of the plant, and the fix from Ripple
// ---------------------------------------------------------------------------

/** One picture of a walk. Bringing it up again, when the presenter comes back to it, has to work as well as the first time. */
interface Scene {
  chapter: string;
  enter: () => void;
  /** Moving on from this picture is the approval. */
  approve?: boolean;
}
interface Walk {
  /** What sets the story going, once the stage is clear. */
  begin: () => void;
  scenes: Scene[];
  /** Whether its fault has been fixed. */
  fixed: () => boolean;
}

/** The plant page with nothing open on it. */
function onPlant() {
  const ui = useUI.getState();
  ui.select(null);
  ui.setPins(true);
  camera.setInset(0);
  if (ui.page !== 'plant') ui.setPage('plant');
}
/** The Ripple page, scrolled to one part of it. The page may only just have been opened, so the scroll waits for it. */
function onRipple(sel: string, block: ScrollLogicalPosition) {
  const ui = useUI.getState();
  if (ui.page !== 'ripple') ui.setPage('ripple');
  const gen = run;
  setTimeout(() => gen === run && show(q(sel), block), 120);
}

function sealWalk(): Walk {
  return {
    begin: () => useSim.getState().trigger('seal'),
    fixed: () => useSim.getState().incidents.seal?.resolvedAt != null,
    scenes: [
      // the incoming check that measures the lot inside its tolerance and passes it
      { chapter: 'One check', enter: () => (onPlant(), camera.fitHall('A', 1500)) },
      // the press: its camera sees the seals seat off-axis, and it goes past its limit while its own health reads normal
      { chapter: 'One machine', enter: () => (onPlant(), camera.fitHall('D', 1500)) },
      // the numbered route: the leak test in the next hall starts failing, pumps queue at rework
      { chapter: 'It travels', enter: () => (onPlant(), camera.fitPlant(1500)) },
      // beyond the gate: the pumps already with customers
      { chapter: 'It travels', enter: () => (onPlant(), camera.fitChain(1500)) },
      // the same flaw on one clock: a machine's lane, its hall, the plant
      { chapter: 'Ripple', enter: () => onRipple('.rp-body', 'start') },
      // every stop it reached
      { chapter: 'Ripple', enter: () => onRipple('.rp-side .hops', 'center') },
      // what it costs to stop it at each one
      { chapter: 'Ripple', enter: () => onRipple('.rp-side .ladder', 'center') },
      // every open fault ranked by what fixing it saves; moving on approves this one
      { chapter: 'Fix it', enter: () => onRipple('.rs.fix', 'center'), approve: true },
      // the lanes clear in the order the flaw travelled
      { chapter: 'Fix it', enter: () => onRipple('.rp-body', 'start') },
      // the plant, inside its limits again
      { chapter: 'Recovered', enter: () => (onPlant(), camera.fitPlant(1500)) },
    ],
  };
}

/** The walks scenarios have, by scenario. */
const WALKS: Record<string, () => Walk> = { seal: sealWalk };
export const hasWalk = (id: string) => id in WALKS;

const chaptersOf = (steps: { chapter: string }[]) => [...new Set(steps.map((s) => s.chapter))];

/** The walk that is playing, and bringing up one of its pictures. */
let walk: Walk | null = null;
function goto(i: number) {
  if (!walk) return;
  const scene = walk.scenes[i];
  // on the picture whose next step is the approval, the button to approve is marked until it has been pressed
  useTour.setState({ step: i, chapter: scene.chapter, awaiting: !!scene.approve && !walk.fixed() });
  scene.enter();
}

/** Clear the stage: a calm plant on the story's own inspection plan, with nothing open. */
function prepare() {
  const ui = useUI.getState();
  ui.setScenarios(false);
  ui.investigate(null);
  ui.select(null);
  ui.setSupport(false);
  ui.setAgent(false);
  ui.setPins(true);
  ui.setPage('plant');
  camera.setInset(0);
  camera.fitPlant(600);
  // the story is about a camera on the seal press, a hardness check on the seals and a leak test
  const pol = usePolicy.getState();
  if (pol.offset !== 0) pol.setOffset(0);
  for (const [id, method] of [['A3', 'sensor'], ['D2', 'video'], ['E1', 'sensor']] as const) {
    const p = pol.plan[id];
    if (p && (p.method !== method || p.threshold !== 0.8)) pol.setStation(id, { method, threshold: 0.8 });
  }
  const sim = useSim.getState();
  sim.reset();
  sim.setRunning(true);
}

async function play(gen: number, steps: Step[]) {
  const c: Ctx = {
    say: (say) => useTour.setState({ say }),
    dbx: (dbx) => useTour.setState({ dbx }),
    card: (card, stage = 0) => useTour.setState({ card, stage }),
    wait: (ms) => wait(gen, ms),
    until: (cond, ms) => until(gen, cond, ms),
    type: (el, text) => type(gen, el, text),
  };
  try {
    prepare();
    for (let i = 0; i < steps.length; i++) {
      skip = false;
      useTour.setState({ step: i, chapter: steps[i].chapter });
      await steps[i].run(c);
    }
    // the demo ends on its last card and stays there
  } catch (err) {
    if (!(err instanceof Stopped)) throw err;
  }
}

export const useTour = create<TourState>((set, get) => ({
  on: false,
  walk: false,
  paused: false,
  step: 0,
  steps: STEPS.length,
  chapter: '',
  chapters: chaptersOf(STEPS),
  say: '',
  card: null,
  stage: 0,
  dbx: null,
  awaiting: false,
  startedAt: 0,
  start: (script = 'demo') => {
    const base = { on: true, paused: false, step: 0, say: '', stage: 0, dbx: null, awaiting: false, startedAt: Date.now() };
    if (script !== 'demo') {
      const w = WALKS[script.walk]?.();
      if (!w?.scenes.length) return;
      run++;
      walk = w;
      set({ ...base, walk: true, steps: w.scenes.length, chapter: w.scenes[0].chapter, chapters: chaptersOf(w.scenes), card: null });
      prepare();
      w.begin();
      goto(0);
      return;
    }
    const gen = ++run;
    walk = null;
    set({ ...base, walk: false, steps: STEPS.length, chapter: STEPS[0].chapter, chapters: chaptersOf(STEPS), card: 'title' });
    void play(gen, STEPS);
  },
  stop: () => {
    run++;
    skip = false;
    walk = null;
    set({ on: false, walk: false, paused: false, card: null, say: '', dbx: null, awaiting: false });
    useSim.getState().setRunning(true);
  },
  next: () => {
    if (walk) {
      const { step } = get();
      // moving on from the picture that asks for it is the approval; once approved there is nothing left to press
      if (walk.scenes[step].approve && !walk.fixed()) approveButton()?.click();
      // past the last picture the app is handed back
      if (step + 1 >= walk.scenes.length) get().stop();
      else goto(step + 1);
      return;
    }
    // while the demo waits for the approval, moving on is the approval
    if (get().awaiting) approveButton()?.click();
    else skip = true;
  },
  back: () => {
    const { step } = get();
    if (walk && step > 0) goto(step - 1);
  },
  toggle: () => {
    const paused = !get().paused;
    set({ paused });
    useSim.getState().setRunning(!paused);
  },
}));

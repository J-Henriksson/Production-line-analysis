import { create } from 'zustand';
import { STATIONS } from '../data/plant';
import {
  DEFAULT_ASSUMPTIONS, DEFAULT_THRESHOLD, defaultPlan, suggestedPlan,
  type Assumptions, type Method, type Plan, type StationPolicy,
} from '../data/policy';

// v2: the default plan became a video model on every station; plans saved before that start again from it
const KEY = 'inspektor-plan-v2';

interface Saved {
  plan: Plan;
  offset: number;
  assumptions: Assumptions;
  /** Which plan the table started from, for the label on the page. */
  origin: 'default' | 'suggested' | 'edited';
}

/** The plan from the last visit. ?policy=default starts from the default plan (for recording a demo). */
function load(): Saved {
  const fresh: Saved = { plan: defaultPlan(), offset: 0, assumptions: DEFAULT_ASSUMPTIONS, origin: 'default' };
  if (new URLSearchParams(location.search).get('policy') === 'default') return fresh;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh;
    const s = JSON.parse(raw) as Partial<Saved>;
    // stations added since the plan was saved get their default
    const plan: Plan = { ...fresh.plan };
    for (const st of STATIONS) {
      const p = (s.plan ?? {})[st.id] as (StationPolicy & { tier?: string }) | undefined;
      if (!p) continue;
      // plans saved while stations had tiers: a limit that was only the tier's default becomes the standard one
      const tierLimit = p.tier === 'critical' ? 0.9 : p.tier === 'low' ? 0.7 : null;
      plan[st.id] = { method: p.method, threshold: tierLimit != null && p.threshold === tierLimit ? DEFAULT_THRESHOLD : p.threshold };
    }
    return {
      plan,
      offset: typeof s.offset === 'number' ? s.offset : 0,
      assumptions: { ...DEFAULT_ASSUMPTIONS, ...(s.assumptions ?? {}), costs: { ...DEFAULT_ASSUMPTIONS.costs, ...(s.assumptions?.costs ?? {}) } },
      origin: s.origin ?? 'edited',
    };
  } catch {
    return fresh;
  }
}

interface PolicyState extends Saved {
  setStation: (id: string, patch: Partial<StationPolicy>) => void;
  setMethod: (id: string, method: Method) => void;
  setOffset: (v: number) => void;
  setAssumptions: (patch: Partial<Assumptions>) => void;
  setCost: (m: Method, v: number) => void;
  /** One station's defect rate, flaws per million; null goes back to the default. */
  setRate: (id: string, ppm: number | null) => void;
  /** Rates for many stations at once, such as those measured in Databricks. */
  setRates: (rates: Record<string, number>, source: 'databricks' | 'edited') => void;
  clearRates: () => void;
  /** Re-plans with these assumptions: the saved ones unless the page hands in its live reading of the line. */
  applySuggested: (a?: Assumptions) => void;
  resetDefault: () => void;
}

const save = (s: Saved) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ plan: s.plan, offset: s.offset, assumptions: s.assumptions, origin: s.origin }));
  } catch {
    /* private mode: the plan just will not persist */
  }
};

export const usePolicy = create<PolicyState>((set, get) => {
  const commit = (patch: Partial<PolicyState>) => {
    set(patch);
    save(get());
  };
  return {
    ...load(),
    setStation: (id, patch) => commit({ plan: { ...get().plan, [id]: { ...get().plan[id], ...patch } }, origin: 'edited' }),
    setMethod: (id, method) => get().setStation(id, { method }),
    setOffset: (offset) => commit({ offset }),
    setAssumptions: (patch) => commit({ assumptions: { ...get().assumptions, ...patch } }),
    setCost: (m, v) => commit({ assumptions: { ...get().assumptions, costs: { ...get().assumptions.costs, [m]: v } } }),
    setRate: (id, ppm) => {
      const rates = { ...get().assumptions.rates };
      if (ppm == null) delete rates[id];
      else rates[id] = ppm;
      const prev = get().assumptions.ratesFrom;
      commit({ assumptions: { ...get().assumptions, rates, ratesFrom: { source: prev?.source === 'databricks' ? 'databricks' : 'edited', at: new Date().toISOString(), stations: Object.keys(rates).length } } });
    },
    setRates: (rates, source) =>
      commit({ assumptions: { ...get().assumptions, rates: { ...get().assumptions.rates, ...rates }, ratesFrom: { source, at: new Date().toISOString(), stations: Object.keys(rates).length } } }),
    clearRates: () => commit({ assumptions: { ...get().assumptions, rates: {}, ratesFrom: null } }),
    applySuggested: (a) => commit({ plan: suggestedPlan(a ?? get().assumptions, get().plan), origin: 'suggested' }),
    resetDefault: () => commit({ plan: defaultPlan(), offset: 0, assumptions: DEFAULT_ASSUMPTIONS, origin: 'default' }),
  };
});

const clampThr = (v: number) => Math.max(0.5, Math.min(0.99, v));

/** The alert limit a station runs with right now: its own, shifted by the plant-wide tighten/loosen. */
export const thrOf = (id: string, s: Pick<PolicyState, 'plan' | 'offset'> = usePolicy.getState()) =>
  clampThr((s.plan[id]?.threshold ?? DEFAULT_THRESHOLD) + s.offset);

export const methodOf = (id: string, s: Pick<PolicyState, 'plan'> = usePolicy.getState()): Method => s.plan[id]?.method ?? 'video';

/** How many stations the plan inspects at all, and how many of those with a camera (video or image). */
const count = (plan: Plan, cameraOnly: boolean) =>
  STATIONS.filter((st) => {
    const m = plan[st.id]?.method;
    return !st.machineOnly && m && m !== 'none' && (!cameraOnly || m === 'video' || m === 'image');
  }).length;
export const useInspectedCount = () => usePolicy((s) => count(s.plan, false));
export const useCameraCount = () => usePolicy((s) => count(s.plan, true));

/** React hook: the live limit for one station. */
export const useThr = (id: string) => usePolicy((s) => thrOf(id, s));
export const useMethod = (id: string) => usePolicy((s) => methodOf(id, s));

// The plan's yearly figures, worked out from the line as it runs.
//
// A station's defect rate and what its inspection costs are not set once for the whole plant. Each
// is calculated, every couple of seconds, from what that station is doing on the line:
//
//   defect rate  its share of the plant-wide rate. A station whose inspection flags more of its
//                parts than the plant normally does has more flaws to catch. The share is the
//                station's normal running and the last two minutes on the line, weighed together,
//                so an incident moves the figure while it lasts.
//   cost         the method's price is for a station of typical throughput. The part of it that is
//                compute or an inspector's time follows the parts the station is really handling:
//                its rate, less what its machine is losing in availability and performance.
//
// Nobody sets a defect rate. The only thing that stands in for the line's reading is a rate
// measured in Databricks, once those are loaded. The yearly totals the demo quotes are the plan's
// model on its default assumptions (data/policy.ts) and do not move with this.

import { useEffect, useState } from 'react';
import { STATIONS } from '../data/plant';
import type { Assumptions } from '../data/policy';
import { usePolicy } from './policy';
import { oee, useSim, type StationRT } from './store';

const CAMS = STATIONS.filter((d) => !d.machineOnly);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
/** The share of parts an inspection flags when its station runs as it normally does, across the plant. */
const NORMAL_FLAGS = mean(CAMS.map((d) => 1 - d.baseline));
const TYPICAL_UPH = mean(CAMS.map((d) => d.uph));
/** How much of a station's figure is the line right now, the rest being its normal running. */
const NOW = 0.3;

/** The assumptions with each station's rate and load read off the line as it stands. */
export function liveAssumptions(a: Assumptions, st: Record<string, StationRT> = useSim.getState().st): Assumptions {
  const rates: Record<string, number> = {};
  const load: Record<string, number> = {};
  for (const def of CAMS) {
    const r = st[def.id];
    if (!r) continue;
    let flagged = 0;
    for (const conf of r.hist) flagged += 1 - conf;
    const now = r.hist.length ? flagged / r.hist.length : 1 - def.baseline;
    rates[def.id] = a.flawsPerMillion * (((1 - NOW) * (1 - def.baseline) + NOW * now) / NORMAL_FLAGS);
    const o = oee(def, r);
    load[def.id] = (def.uph * o.a * o.p) / TYPICAL_UPH;
  }
  return { ...a, rates: { ...rates, ...a.rates }, load };
}

/** The live assumptions, read again every couple of seconds. */
export function useLiveAssumptions(): Assumptions {
  const a = usePolicy((s) => s.assumptions);
  const [live, setLive] = useState(() => liveAssumptions(a));
  useEffect(() => {
    setLive(liveAssumptions(a));
    const t = window.setInterval(() => setLive(liveAssumptions(a)), 2000);
    return () => clearInterval(t);
  }, [a]);
  return live;
}

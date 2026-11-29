// Incidents. Each one degrades a set of stations over time
// and carries the "detective" narrative: suspects, evidence, impact, actions.

import type { HallId } from './plant';
import type { Method } from './policy';

export interface Effect {
  station: string;
  delay: number; // s after incident start
  ramp: number; // s to reach full magnitude
  mag: number; // drop at full effect
  comp?: string; // machine effects only: the component that is failing
  /** Product effects: how much of the drop each inspection method can see (0–1). Unset methods use the equipment default. */
  seen?: Partial<Record<Method, number>>;
}

export type SourceKind = 'vision' | 'mes' | 'erp' | 'crm' | 'iot';

export type StepKind = SourceKind | 'supplier' | 'field';

export interface RippleStep {
  node: string; // station id, 'SUP' or 'CUST'
  via?: string; // node this step is reached from (defaults to the previous step)
  title: string;
  what: string; // what the flaw does here
  pin: string; // short note for the map pin
  lag: string; // time since the flaw entered the plant
  kind: StepKind; // which data source shows it
  units?: number; // suspect units sitting at this stage
  cause?: boolean;
  chain?: string; // the supplier or customer this step points at, beyond the fence
  /** The station looked at these parts and passed them: shown as this label instead of a drift state. */
  passed?: string;
  /** The step belongs to earlier deliveries, not to today's flaw (the field complaints). */
  earlier?: boolean;
}

/** One line of evidence: a claim, the table it comes from, and the query that proves it. */
export interface Evidence {
  text: string;
  source: string;
  kind: SourceKind;
  stat?: string;
  /** A named query in server/queries/ that the Databricks App runs to check this claim live. */
  query?: string;
  /** The same check as a plain question, for Genie when the named query cannot run. */
  ask?: string;
}

/** A recommended action: what to do, why the data says so, and where its numbers come from. */
export interface Action {
  label: string;
  detail: string;
  owner: string;
  /** The finding that triggers it. */
  why: string;
  /** The table its quantities are counted from. */
  from: string;
}

export interface LadderRung {
  stage: string;
  action: string;
  per: number; // SEK per unit to contain it here
  units: number;
  /** The nodes on the route where catching it means containing it at this stage. */
  at: string[];
}

export interface Scenario {
  id: string;
  code: string;
  title: string;
  short: string;
  origin: string;
  hall: HallId;
  defect: string;
  effects: Effect[]; // what happens to product quality
  machine: Effect[]; // what happens to machine health. Empty means the machines are fine.
  supportCases: number;
  rootCause: { title: string; confidence: number; summary: string };
  suspects: { label: string; p: number; detail: string }[];
  evidence: Evidence[];
  /** The ripple: every place this one flaw lands, in causal order. */
  steps: RippleStep[];
  /** What the same flaw costs depending on where it is stopped. */
  ladder: LadderRung[];
  impact: { wip: number; field: number; exposure: number; window: string };
  /** Which containment playbook the actions come from: the kind of cause decides the steps. */
  playbook: string;
  actions: Action[];
  chat: { q: string; a: string; cites: string[] };
  /** A finding about the specification itself: what the data says the limit should be. */
  spec?: SpecFinding;
}

/** Failure rate downstream, binned by an incoming measurement, against its spec limits. */
export interface SpecFinding {
  measure: string;
  unit: string;
  failure: string; // what is failing downstream
  current: { lo: number; hi: number; label: string };
  proposed: { lo: number; hi: number; label: string };
  bins: { x: number; rate: number; units: number }[];
  baseline: number; // failure rate across all units
  lift: number; // how much more often units below the proposed limit fail
  lotsRejected: string[]; // lots in the window the proposed limit would have rejected
  lotsTotal: number;
  window: string;
  rejectCost: number; // SEK: seals that would have been sent back
  avoided: number; // SEK: rework and field cost those lots caused
  sql: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'seal',
    code: 'INC-2291',
    title: 'Shaft-seal seating anomaly → field leakage risk',
    short: 'Seal seating anomaly',
    origin: 'D2',
    hall: 'D',
    defect: 'seal_misaligned',
    effects: [
      // onsets follow the causal order, so the ripple reads correctly over time
      { station: 'A3', delay: 0, ramp: 10, mag: 0.085, seen: { sensor: 1, manual: 0.6, image: 0.15, video: 0.15, acoustic: 0 } },
      { station: 'D2', delay: 3, ramp: 30, mag: 0.27, seen: { video: 1, image: 0.35, sensor: 0, manual: 0.1, acoustic: 0 } },
      { station: 'E1', delay: 13, ramp: 26, mag: 0.22, seen: { sensor: 1, video: 0.5, image: 0.3, acoustic: 0.5, manual: 0.3 } },
      { station: 'E5', delay: 20, ramp: 18, mag: 0.085 },
    ],
    machine: [],
    supportCases: 17,
    rootCause: {
      title: 'Supplier lot SL-2291 · EPDM shaft seals (SUP-114)',
      confidence: 0.87,
      summary:
        'Seals from lot SL-2291 are 2 Shore A softer than spec midpoint. On Seal Press S3 they seat 0.3–0.5 mm off-axis, which the vision model flags as seal_misaligned. The same lot is in 1,180 shipped pumps — and matches 15 of 17 recent leakage complaints.',
    },
    suspects: [
      { label: 'Supplier lot SL-2291 (SUP-114)', p: 0.87, detail: 'Onset within 9 min of lot change on S3' },
      { label: 'S3 press-force calibration', p: 0.07, detail: 'Force curve nominal, last cal. 6 days ago' },
      { label: 'Shift B changeover', p: 0.04, detail: 'Drift persists across shift boundary' },
      { label: 'Ambient humidity, Hall D', p: 0.02, detail: '41% RH · within normal band' },
    ],
    evidence: [
      { kind: 'vision', source: 'vision.inference_events', text: 'S3 camera confidence fell 0.97 → 0.71 within 9 min of lot SL-2291 being loaded. The flagged frames show the seal lip off-axis.', stat: '−0.26', query: 'seal_camera_drop', ask: 'How did the average camera confidence at station D2 change in the 30 minutes before and after seal lot SL-2291 was loaded?' },
      { kind: 'mes', source: 'mes.test_results', text: 'Leak-test failures on pumps carrying SL-2291 seals: 11.8 % against 2.6 % for all other pumps.', stat: '4.5×', query: 'seal_lot_failures', ask: 'For each shaft-seal supplier lot, what is the leak-test failure rate at station E1 compared with the overall rate?' },
      { kind: 'crm', source: 'crm.support_cases', text: '17 support cases in 21 days mention shaft-seal leakage (“läcker vid axeltätningen”). 15 trace by serial number to seals from supplier SUP-114.', stat: '15/17', query: 'seal_tickets_by_supplier', ask: 'How many shaft-seal leakage support cases in the last 21 days trace by serial number to each seal supplier?' },
      { kind: 'erp', source: 'erp.supplier_lots', text: 'Incoming QC measured 68 Shore A on SL-2291: inside the 70 ± 3 tolerance, but at its lower edge. The previous 12 lots averaged 70.4.', stat: '68 ShA', query: 'seal_lot_hardness', ask: 'What incoming hardness was measured on the last 13 shaft-seal lots, by supplier?' },
    ],
    steps: [
      { node: 'SUP', chain: 'S3', cause: true, kind: 'supplier', title: 'Seal lot SL-2291', lag: 'today', pin: 'Lot SL-2291 · 68 Shore A', what: 'EPDM seals 2 Shore A softer than nominal. Still inside the 70 ± 3 tolerance.' },
      { node: 'A3', kind: 'erp', title: 'Seal & O-ring QC', lag: '+0 min', pin: 'Passed at tolerance edge', passed: 'Passed · in spec', what: 'Measured 68 Shore A and passed. Nothing was out of spec, so nothing was flagged.' },
      { node: 'D2', kind: 'vision', title: 'Seal Press S3', lag: '+9 min', pin: 'Seats 0.4 mm off-axis', units: 96, what: 'The softer seals seat 0.3–0.5 mm off-axis in 23 % of press cycles. The press itself reads normal.' },
      { node: 'E1', kind: 'mes', title: 'Hydrostatic Leak Test', lag: '+38 min', pin: 'Leak fails 4.5×', units: 64, what: 'Leak-test failures climb from 2.6 % to 11.8 % on pumps carrying this lot.' },
      { node: 'E5', kind: 'mes', title: 'Rework Cell', lag: '+52 min', pin: '23 pumps to re-seal', units: 23, what: 'Pumps that fail the leak test queue here to be re-sealed and re-tested.' },
      { node: 'CUST', via: 'E1', kind: 'field', earlier: true, title: 'Earlier SUP-114 lots, in the field', lag: 'last 3 weeks', pin: '17 leakage cases', what: 'Not today\'s lot: 1,180 pumps shipped with seals from the supplier\'s two previous soft lots (SL-2265, SL-2278). 17 leakage cases in 21 days, 15 traced to them.' },
    ],
    ladder: [
      { stage: 'Incoming QC', action: 'Reject the lot at the dock', per: 9, units: 2400, at: ['A3'] },
      { stage: 'Seal press', action: 'Re-press before the housing is closed', per: 140, units: 96, at: ['D2', 'D3'] },
      { stage: 'Leak test & rework', action: 'Strip, re-seal and re-test finished pumps', per: 620, units: 412, at: ['E1', 'E5', 'F4'] },
      { stage: 'Field', action: 'Service visit and seal kit per pump', per: 1800, units: 1180, at: ['CUST'] },
    ],
    impact: { wip: 412, field: 1180, exposure: 2_380_000, window: '90 days' },
    playbook: 'Supplier lot',
    actions: [
      { label: 'Quarantine lot SL-2291 and switch S3 to lot SL-2304', detail: '38 cartons in Hall A rack 4 · SL-2304 measured 70.6 Shore A', owner: 'Inbound QC', why: 'Suspect 1 at 87 %: the drop on S3 starts within 9 min of this lot', from: 'erp.supplier_lots' },
      { label: 'Hold and re-test the 412 pumps in the plant that carry SL-2291 seals', detail: 'On LT-1 · about 5.2 h of test time', owner: 'Test & Validation', why: 'Pumps with this lot fail the leak test 4.5× as often', from: 'mes.unit_components' },
      { label: 'Send a seal-kit notice for the 1,180 shipped pumps with SUP-114 seals', detail: '6 customers · the serial numbers are listed', owner: 'Customer service', why: '15 of 17 leakage cases trace to this supplier\'s earlier lots', from: 'erp.units_shipped' },
      { label: 'Open an 8D and a supplier corrective action with SUP-114', detail: 'D1–D4 filled in from this case · proposes raising the incoming limit to 69 Shore A', owner: 'Quality engineering', why: 'Three soft lots in a row from one supplier; failures rise below 69 Shore A', from: 'erp.supplier_lots' },
    ],
    spec: {
      measure: 'Seal hardness at incoming QC',
      unit: 'Shore A',
      failure: 'leak-test failure rate',
      current: { lo: 67, hi: 73, label: '70 ± 3' },
      proposed: { lo: 69, hi: 73, label: '69–73' },
      bins: [
        { x: 67, rate: 0.139, units: 410 },
        { x: 68, rate: 0.118, units: 2_640 },
        { x: 69, rate: 0.031, units: 11_900 },
        { x: 70, rate: 0.025, units: 38_200 },
        { x: 71, rate: 0.024, units: 29_800 },
        { x: 72, rate: 0.026, units: 9_700 },
        { x: 73, rate: 0.03, units: 1_350 },
      ],
      baseline: 0.029,
      lift: 4.7,
      lotsRejected: ['SL-2265', 'SL-2278', 'SL-2291'],
      lotsTotal: 41,
      window: '90 days',
      rejectCost: 65_000,
      avoided: 2_380_000,
      sql: `SELECT floor(l.iqc_value)                  AS hardness_shore_a,
       count(*)                                AS units,
       avg((t.result = 'fail')::int)           AS leak_fail_rate
FROM inspektor.mes.test_results t
JOIN inspektor.mes.unit_components c USING (serial)
JOIN inspektor.erp.supplier_lots   l ON l.lot = c.supplier_lot
WHERE t.station = 'E1' AND c.component = 'shaft_seal'
  AND t.ts >= current_date() - INTERVAL 90 DAYS
GROUP BY 1 ORDER BY 1`,
    },
    chat: {
      q: 'Why is Seal Press S3 flagged, and is it related to the leakage complaints?',
      a: 'Yes — with high confidence. Since 13:52 the S3 video model sees the shaft seal seated off-axis in about 23 % of cycles; normal is under 1 %. The onset lines up with the switch to seal lot SL-2291 from supplier SUP-114. Downstream, leak-test failures on units with that lot are 4.5× baseline. I traced the 17 leakage complaints from the last three weeks back through serial → batch → seal lot: 15 of them carry SUP-114 seals from the two previous deliveries, which were also at the soft end of the hardness spec. Recommended: quarantine SL-2291, switch S3 to lot SL-2304, and re-test the 412 units in WIP.',
      cites: ['vision.inference_events', 'mes.test_results', 'crm.support_cases', 'erp.supplier_lots'],
    },
  },
  {
    id: 'spindle',
    code: 'INC-2294',
    title: 'Spindle bearing wear on CNC Lathe M7 → bore tolerance drift',
    short: 'Spindle vibration drift',
    origin: 'B2',
    hall: 'B',
    defect: 'chatter_marks',
    effects: [
      { station: 'B2', delay: 9, ramp: 46, mag: 0.24, seen: { video: 1, acoustic: 0.8, image: 0.6, sensor: 0.3, manual: 0.3 } },
      { station: 'B5', delay: 14, ramp: 40, mag: 0.13, seen: { sensor: 1, manual: 0.5, video: 0.3, image: 0.2, acoustic: 0 } },
      { station: 'D1', delay: 22, ramp: 30, mag: 0.065 },
      { station: 'E3', delay: 28, ramp: 30, mag: 0.1, seen: { acoustic: 1, sensor: 1, video: 0.3, image: 0, manual: 0.2 } },
    ],
    machine: [{ station: 'B2', delay: 0, ramp: 36, mag: 0.31, comp: 'spindle' }],
    supportCases: 0,
    rootCause: {
      title: 'Spindle bearing wear · CNC Lathe M7',
      confidence: 0.91,
      summary:
        'Spindle vibration on M7 has risen 38 % over six hours. The vision model sees chatter marks forming on the bore, and the CMM confirms the bore diameter is drifting toward the upper tolerance. Projected breach in ~45 min at the current rate.',
    },
    suspects: [
      { label: 'M7 spindle bearing wear', p: 0.91, detail: 'Vibration RMS +38 % · 6 h trend' },
      { label: 'Insert wear (tool T04)', p: 0.06, detail: 'Tool life 71 % used' },
      { label: 'Casting hardness variation', p: 0.03, detail: 'Lot spread normal' },
    ],
    evidence: [
      { kind: 'iot', source: 'iot.machine_telemetry', text: 'Spindle vibration RMS on M7 up 38 % in 6 h; dominant peak at 1× BPFO bearing frequency.', stat: '+38 %' },
      { kind: 'vision', source: 'vision.inference_events', text: 'Chatter-mark pattern on bore surface in 19 % of clips, concentrated after 40 min of continuous run.', stat: '19 %' },
      { kind: 'mes', source: 'mes.cmm_measurements', text: 'Bore Ø drifting +0.018 mm toward the +0.025 mm limit (CMM-1, last 40 parts).', stat: '+0.018' },
    ],
    steps: [
      { node: 'B2', cause: true, kind: 'iot', title: 'CNC Lathe M7 spindle', lag: '−6 h', pin: 'Vibration +38 %', what: 'Spindle bearing wear. Vibration RMS up 38 % over six hours, chatter marks on 19 % of bores.' },
      { node: 'B5', kind: 'mes', title: 'CMM Measurement', lag: '+40 min', pin: 'Bore Ø +0.018 mm', units: 40, what: 'Bore diameter drifts +0.018 mm toward the +0.025 mm limit.' },
      { node: 'D1', kind: 'mes', title: 'Bearing Press', lag: '+1 day', pin: 'Loose bearing fit', units: 18, what: 'Oversize bores give a loose bearing fit. Press force falls outside its window.' },
      { node: 'E3', kind: 'mes', title: 'Vibration & Noise Test', lag: '+1 day', pin: 'Imbalance flags ↑', units: 28, what: 'Imbalance flags rise on pumps built from M7 housings.' },
      { node: 'CUST', kind: 'field', title: 'Customers & field', lag: 'not yet', pin: 'Nothing shipped yet', what: 'Nothing has shipped yet. 86 housings are still inside the plant.' },
    ],
    ladder: [
      { stage: 'At the lathe', action: 'Cut the feed rate, swap the bearing at shift change', per: 60, units: 86, at: ['B2'] },
      { stage: 'After machining', action: 'Scrap housings that leave tolerance', per: 2400, units: 86, at: ['B5'] },
      { stage: 'Final test', action: 'Tear down pumps that fail the vibration test', per: 5050, units: 86, at: ['D1', 'E3', 'CUST'] },
    ],
    impact: { wip: 86, field: 0, exposure: 640_000, window: 'this week' },
    playbook: 'Machine wear',
    actions: [
      { label: 'Reduce M7 feed rate by 8 % until shift change', detail: 'Keeps Ø inside tolerance', owner: 'Machining lead', why: 'Bore diameter is trending toward the +0.025 mm limit', from: 'mes.test_results' },
      { label: 'Schedule spindle bearing swap at 14:00', detail: 'Spare in stock · 2.5 h job', owner: 'Maintenance', why: 'Spindle vibration up 38 % over six hours', from: 'iot.machine_telemetry' },
      { label: 'Route Ø-critical variants to Lathe L1', detail: 'L1 at 74 % utilisation', owner: 'Production planning', why: 'Keeps tight-tolerance housings off M7 until the swap', from: 'mes.units' },
    ],
    chat: {
      q: 'Will M7 produce scrap before the planned maintenance window?',
      a: 'At the current rate, yes. The bore diameter is trending +0.0004 mm per part and will cross the +0.025 mm limit in roughly 45 minutes, about 2 hours before the next planned stop. Dropping the feed rate 8 % flattens the trend enough to reach the 14:00 shift change, when the spindle bearing can be swapped (spare in stock).',
      cites: ['iot.machine_telemetry', 'mes.cmm_measurements', 'vision.inference_events'],
    },
  },
  {
    id: 'oven',
    code: 'INC-2297',
    title: 'Curing oven zone 3 temperature drift → under-cured coating',
    short: 'Oven Z3 temperature drift',
    origin: 'C3',
    hall: 'C',
    defect: 'under_cure',
    effects: [
      { station: 'C3', delay: 0, ramp: 28, mag: 0.25, seen: { video: 1, image: 0.8, sensor: 0, manual: 0.2, acoustic: 0 } },
      { station: 'C4', delay: 9, ramp: 26, mag: 0.14, seen: { image: 1, video: 1, manual: 0.6, sensor: 0.4, acoustic: 0 } },
      { station: 'D1', delay: 18, ramp: 26, mag: 0.065 },
    ],
    machine: [{ station: 'C3', delay: 0, ramp: 24, mag: 0.2, comp: 'tc' }],
    supportCases: 0,
    rootCause: {
      title: 'Zone 3 thermocouple drift · Curing Oven OVN-3',
      confidence: 0.83,
      summary:
        'The thermal camera shows parts leaving zone 3 about 14 °C cooler than the recipe. The zone controller still reports setpoint, which points to a drifting thermocouple rather than a heater fault.',
    },
    suspects: [
      { label: 'Zone 3 thermocouple drift', p: 0.83, detail: 'Controller reads 200 °C · camera 186 °C' },
      { label: 'Heater element degradation', p: 0.12, detail: 'Current draw nominal' },
      { label: 'Line speed change', p: 0.05, detail: 'Speed unchanged 72 h' },
    ],
    evidence: [
      { kind: 'vision', source: 'vision.thermal_frames', text: 'Part surface temperature at zone-3 exit 186 °C vs 200 °C recipe across the last 22 racks.', stat: '−14 °C' },
      { kind: 'iot', source: 'iot.oven_controller', text: 'Zone-3 controller reports setpoint reached; heater duty cycle 6 % lower than zones 2 and 4.', stat: '−6 %' },
      { kind: 'mes', source: 'mes.coating_tests', text: 'Cross-hatch adhesion failures on CI-1 up from 0.4 % to 3.1 %.', stat: '7.8×' },
    ],
    steps: [
      { node: 'C3', cause: true, kind: 'vision', title: 'Curing Oven zone 3', lag: '0 min', pin: 'Parts −14 °C', what: 'A drifting thermocouple reads 14 °C high. Parts leave zone 3 under-cured.' },
      { node: 'C4', kind: 'mes', title: 'Coating Inspection', lag: '+18 min', pin: 'Adhesion fails 7.8×', units: 64, what: 'Cross-hatch adhesion failures go from 0.4 % to 3.1 %.' },
      { node: 'D1', kind: 'mes', title: 'Bearing Press', lag: '+2 h', pin: 'Coating chips', units: 40, what: 'Under-cured coating chips around the bore when the bearing is pressed.' },
      { node: 'E4', kind: 'vision', title: 'Final Visual Inspection', lag: '+5 h', pin: 'Cosmetic rejects', units: 28, what: 'Cosmetic rejects expected on every housing from the affected racks.' },
      { node: 'CUST', kind: 'field', title: 'Customers & field', lag: 'months', pin: 'Corrosion claims', what: 'If shipped, corrosion claims follow in 6–12 months.' },
    ],
    ladder: [
      { stage: 'At the oven', action: 'Offset zone 3 and re-cure two racks', per: 35, units: 132, at: ['C3'] },
      { stage: 'Coating inspection', action: 'Strip and recoat', per: 480, units: 132, at: ['C4'] },
      { stage: 'After assembly', action: 'Tear down, recoat, rebuild', per: 2590, units: 132, at: ['D1', 'E4', 'CUST'] },
    ],
    impact: { wip: 132, field: 0, exposure: 410_000, window: 'this week' },
    playbook: 'Process setting',
    actions: [
      { label: 'Raise zone-3 offset +14 °C (temporary)', detail: 'Validated against thermal model', owner: 'Surface lead', why: 'The camera reads parts 14 °C colder than the controller does', from: 'vision.inference_events' },
      { label: 'Replace zone-3 thermocouple', detail: '30 min · next rack gap', owner: 'Maintenance', why: 'Suspect 1 at 83 %: thermocouple drift', from: 'iot.machine_telemetry' },
      { label: 'Hold 2 racks for adhesion re-test', detail: '64 housings', owner: 'Quality engineering', why: 'Adhesion failures 7.8× normal on racks cured since the drift began', from: 'mes.test_results' },
    ],
    chat: {
      q: 'Is the oven actually too cold, or is the camera wrong?',
      a: 'The oven is too cold. The thermal camera is cross-checked against two reference emitters in frame and agrees with them within 1.5 °C. Zone 3 is the only zone where the controller reports setpoint while heater duty drops, which is the signature of a thermocouple reading high. Adhesion failures at CI-1 started 18 minutes after the drift began, matching oven dwell time.',
      cites: ['vision.thermal_frames', 'iot.oven_controller', 'mes.coating_tests'],
    },
  },
  {
    id: 'air',
    code: 'INC-2301',
    title: 'Compressed-air pressure sag → under-torqued joints across assembly',
    short: 'Air pressure sag',
    origin: 'D5',
    hall: 'D',
    defect: 'under_torque',
    effects: [
      { station: 'D5', delay: 10, ramp: 30, mag: 0.25, seen: { sensor: 1, video: 0.6, acoustic: 0.3, manual: 0.3, image: 0.2 } },
      { station: 'D1', delay: 15, ramp: 26, mag: 0.085 },
      { station: 'E3', delay: 27, ramp: 26, mag: 0.1, seen: { acoustic: 1, sensor: 1, video: 0.3, image: 0, manual: 0.2 } },
    ],
    machine: [
      { station: 'U1', delay: 0, ramp: 28, mag: 0.3, comp: 'pres' },
      { station: 'D5', delay: 5, ramp: 26, mag: 0.2, comp: 'air' },
      { station: 'D1', delay: 7, ramp: 26, mag: 0.17, comp: 'air' },
      { station: 'D2', delay: 8, ramp: 26, mag: 0.1, comp: 'air' },
      { station: 'D3', delay: 9, ramp: 26, mag: 0.12, comp: 'air' },
      { station: 'D4', delay: 9, ramp: 26, mag: 0.12, comp: 'air' },
    ],
    supportCases: 0,
    rootCause: {
      title: 'Clogged intake filter · Compressed Air CMP-1',
      confidence: 0.84,
      summary:
        'Line pressure has sagged from 6.8 to 5.9 bar. Every pneumatic tool in assembly is running short of air: the nutrunners at the torque station reach only 86 % of target torque, and the bearing press is not seating fully. No single machine in assembly is faulty. They share a supply.',
    },
    suspects: [
      { label: 'CMP-1 intake filter clogged', p: 0.84, detail: 'Filter pressure drop 18 → 61 mbar · last changed 11 weeks ago' },
      { label: 'Regulator at Torque Station TQ-4', p: 0.09, detail: 'Would not explain the bearing press' },
      { label: 'Nutrunner calibration', p: 0.05, detail: 'All four tools drifted together' },
      { label: 'Fastener lot', p: 0.02, detail: 'Thread friction within spec' },
    ],
    evidence: [
      { kind: 'iot', source: 'iot.utilities_telemetry', text: 'Line pressure at CMP-1 fell from 6.8 to 5.9 bar over 40 min while compressor load rose to 94 %.', stat: '−0.9 bar' },
      { kind: 'iot', source: 'iot.machine_telemetry', text: 'Five pneumatic stations in Hall D report low air supply in the same minute. Final torque on TQ-4 is 86 % of target.', stat: '5 at once' },
      { kind: 'vision', source: 'vision.inference_events', text: 'Torque-mark witness lines misaligned on 21 % of joints at TQ-4: the bolt head stops short of its mark.', stat: '21 %' },
      { kind: 'mes', source: 'mes.test_results', text: 'Vibration test VN-1 flags loose-fit signatures on pumps built in the last 35 min.', stat: '3.4×' },
    ],
    steps: [
      { node: 'U1', cause: true, kind: 'iot', title: 'Compressed Air CMP-1', lag: '−40 min', pin: 'Line pressure 5.9 bar', what: 'A clogging intake filter. Line pressure sags from 6.8 to 5.9 bar while the compressor works harder.' },
      { node: 'D5', kind: 'vision', title: 'Torque Station', lag: '+6 min', pin: 'Torque 86 % of target', units: 64, what: 'Pneumatic nutrunners reach 86 % of target torque. One joint in five is under-torqued.' },
      { node: 'D1', via: 'U1', kind: 'iot', title: 'Bearing Press', lag: '+8 min', pin: 'Press force low', units: 38, what: 'Press force falls short. Bearings are not fully seated in the housing.' },
      { node: 'E3', via: 'D5', kind: 'mes', title: 'Vibration & Noise Test', lag: '+35 min', pin: 'Loose-fit signatures', units: 18, what: 'Pumps built on low air show loose-fit vibration signatures at 3.4× the normal rate.' },
      { node: 'CUST', kind: 'field', title: 'Customers & field', lag: 'not yet', pin: 'Nothing shipped yet', what: 'Nothing has shipped. 120 pumps built on low air are still inside the plant.' },
    ],
    ladder: [
      { stage: 'At the compressor', action: 'Swap the intake filter, hold the line 20 minutes', per: 40, units: 120, at: ['U1'] },
      { stage: 'At the torque station', action: 'Re-torque every joint made on low air', per: 310, units: 120, at: ['D5', 'D1'] },
      { stage: 'Final test', action: 'Tear down pumps that fail the vibration test', per: 2900, units: 120, at: ['E3', 'CUST'] },
    ],
    impact: { wip: 120, field: 0, exposure: 390_000, window: 'this shift' },
    playbook: 'Utility supply',
    actions: [
      { label: 'Swap the intake filter on CMP-1', detail: 'Spare in stock · 20 min', owner: 'Maintenance', why: 'Filter pressure drop 18 → 61 mbar', from: 'iot.utilities_telemetry' },
      { label: 'Hold TQ-4 and BP-1 until line pressure is back above 6.5 bar', detail: 'Interlock on air supply', owner: 'Assembly lead', why: 'Both stations run on the same air line, now at 5.9 bar', from: 'iot.utilities_telemetry' },
      { label: 'Re-torque 120 pumps built since 13:10', detail: 'Est. 2.1 h at the torque station', owner: 'Assembly lead', why: 'Joints made on low air land at 86 % of target torque', from: 'mes.unit_station_log' },
    ],
    chat: {
      q: 'Five stations in assembly are drifting at once. Are these five separate faults?',
      a: 'No, it is one fault. All five are pneumatic, they sit in the same hall, and they started drifting within the same minute. The only thing they share is the compressed-air supply, and line pressure at CMP-1 has fallen from 6.8 to 5.9 bar as its intake filter clogs. The torque station is hit hardest because nutrunner torque depends directly on supply pressure: joints are landing at 86 % of target. Swap the filter, hold the two affected stations until pressure recovers, and re-torque the 120 pumps built since 13:10.',
      cites: ['iot.utilities_telemetry', 'iot.machine_telemetry', 'vision.inference_events', 'mes.test_results'],
    },
  },
];

export const SCENARIO_BY_ID = Object.fromEntries(SCENARIOS.map((s) => [s.id, s])) as Record<string, Scenario>;

export const SUPPORT_CASES = [
  { id: 'CS-48211', days: 1, channel: 'email', lang: 'SV', customer: 'Utility · Mälardalen', text: 'Pumpen läcker vid axeltätningen efter ca 3 veckors drift. Vatten under motorn varje morgon.', en: 'Pump leaks at the shaft seal after ~3 weeks of operation. Water under the motor every morning.', symptom: 'shaft_seal_leak', serial: 'FP-80-224981', lot: 'SL-2278', linked: true },
  { id: 'CS-48207', days: 2, channel: 'portal', lang: 'EN', customer: 'Aquaculture · Jutland', text: 'Visible drip from seal housing on two units, installed 18 days ago.', en: 'Visible drip from seal housing on two units, installed 18 days ago.', symptom: 'shaft_seal_leak', serial: 'FP-80-224310', lot: 'SL-2278', linked: true },
  { id: 'CS-48195', days: 3, channel: 'phone', lang: 'SV', customer: 'Property mgmt · Uppsala', text: 'Kund rapporterar fukt kring pumphuset, misstänker tätning.', en: 'Customer reports moisture around the pump housing, suspects the seal.', symptom: 'shaft_seal_leak', serial: 'FP-65-223877', lot: 'SL-2265', linked: true },
  { id: 'CS-48190', days: 3, channel: 'email', lang: 'NO', customer: 'District heating · Bergen', text: 'Lekkasje ved akseltetning, pumpe nr 2 av 4.', en: 'Leak at the shaft seal, pump no. 2 of 4.', symptom: 'shaft_seal_leak', serial: 'FP-80-224118', lot: 'SL-2278', linked: true },
  { id: 'CS-48181', days: 4, channel: 'email', lang: 'DA', customer: 'Fish farm · Hirtshals', text: 'Pumpen lækker ved akseltætningen, fundet ved morgentjek. Installeret for 16 dage siden.', en: 'The pump leaks at the shaft seal, found at the morning check. Installed 16 days ago.', symptom: 'shaft_seal_leak', serial: 'FP-80-224402', lot: 'SL-2278', linked: true },
  { id: 'CS-48172', days: 5, channel: 'portal', lang: 'EN', customer: 'Process industry · Turku', text: 'Noise at start-up, settles after 10 seconds.', en: 'Noise at start-up, settles after 10 seconds.', symptom: 'startup_noise', serial: 'FP-50-221034', lot: '—', linked: false },
  { id: 'CS-48166', days: 6, channel: 'phone', lang: 'SV', customer: 'Water utility · Gävleborg', text: 'Droppar från pumpen, tätningen verkar inte sitta rätt.', en: 'Dripping from the pump, the seal does not seem seated correctly.', symptom: 'shaft_seal_leak', serial: 'FP-80-223560', lot: 'SL-2265', linked: true },
  { id: 'CS-48151', days: 8, channel: 'email', lang: 'EN', customer: 'Building services · Hamburg', text: 'Display shows E-14 after power cut.', en: 'Display shows E-14 after power cut.', symptom: 'controller_fault', serial: 'FP-50-219877', lot: '—', linked: false },
  { id: 'CS-48139', days: 9, channel: 'portal', lang: 'SV', customer: 'Municipality · Närke', text: 'Läckage efter 2 veckor, tredje gången i år på samma modell.', en: 'Leakage after 2 weeks, third time this year on the same model.', symptom: 'shaft_seal_leak', serial: 'FP-80-223201', lot: 'SL-2265', linked: true },
];

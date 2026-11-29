// ---------------------------------------------------------------------------
// Plant model: a pump manufacturer.
// World coordinates: 1 unit ≈ 0.1 m. Halls hold stations in local coordinates.
//
// The layout follows how Nordic heavy manufacturers tend to build: goods in and
// incoming inspection, parallel machining lines per component (housings on one,
// shafts on another), heat and surface treatment, a sub-assembly shop feeding a
// takt-driven main line at a marriage point, end-of-line test cells with a
// rework loop, and dispatch. Utilities sit in the middle and serve all of it.
// ---------------------------------------------------------------------------

export const ORG = {
  product: 'Inspektor',
  tagline: 'Video-native quality intelligence',
  company: 'Fjällström Pumps AB',
  site: 'Västerås Plant 2',
  workspace: 'prod-quality · eu-north-1',
  catalog: 'team_road2air', // the hackathon workspace's catalog, so names on screen match what Genie and the queries use
};

export type HallId = 'A' | 'B' | 'C' | 'G' | 'U' | 'D' | 'E' | 'F';
export type ExtId = 'SUP' | 'CUST';
export type SceneKind = 'conveyor' | 'cnc' | 'press' | 'robot' | 'thermal' | 'paint';
export type PartKind = 'housing' | 'box' | 'casting' | 'bearing' | 'seal' | 'impeller' | 'pump';
export type Equip =
  | 'dock' | 'bench' | 'cnc' | 'mill' | 'robot' | 'press' | 'oven'
  | 'booth' | 'wash' | 'test' | 'cmm' | 'pallet' | 'kiosk' | 'util';
export type LabelPos = 'top' | 'bottom' | 'left' | 'right';
export type Service = 'air' | 'coolant' | 'cooling';

export interface StationDef {
  id: string;
  hall: HallId;
  name: string;
  code: string;
  kind: SceneKind;
  part: PartKind;
  equip: Equip;
  x: number;
  y: number;
  fw: number;
  fh: number;
  baseline: number; // normal product-quality confidence
  health: number; // normal machine health
  uph: number;
  classes: string[];
  label?: LabelPos;
  /** A machine with no product of its own (compressors, coolant): health only, no camera. */
  machineOnly?: boolean;
  supplies?: Service;
  /** SEK: what one part is worth as it leaves this station (material plus all work so far). */
  value: number;
  /** An inspection or test station: its job is to stop flaws, not to add to the part. */
  gate: boolean;
}

export interface PortDef {
  id: string;
  x: number;
  y: number;
  side: 'l' | 'r' | 't' | 'b';
  dir: 'in' | 'out';
  peer: HallId | ExtId;
}

export interface HallDef {
  id: HallId;
  name: string;
  short: string;
  x: number;
  y: number;
  w: number;
  h: number;
  ports: PortDef[];
  lead: string;
}

export interface FlowDef {
  from: string;
  to: string;
  mode?: PathMode;
  mid?: number;
  rework?: boolean;
}

export interface LinkDef {
  id: string;
  from: string; // port id or ext id
  to: string;
  pts: [number, number][];
  label: string;
  rework?: boolean;
  labelAt?: [number, number];
}

export interface ExtDef {
  id: ExtId;
  name: string;
  sub: string;
  x: number;
  y: number;
}

export const HALLS: HallDef[] = [
  {
    id: 'A', name: 'Goods In & Incoming QC', short: 'Goods in', x: 0, y: 0, w: 540, h: 520, lead: 'M. Lindqvist',
    ports: [
      { id: 'A.in', x: 0, y: 260, side: 'l', dir: 'in', peer: 'SUP' },
      { id: 'A.outB', x: 540, y: 260, side: 'r', dir: 'out', peer: 'B' },
      { id: 'A.outD', x: 440, y: 520, side: 'b', dir: 'out', peer: 'D' },
      { id: 'A.outG', x: 500, y: 520, side: 'b', dir: 'out', peer: 'G' },
    ],
  },
  {
    id: 'B', name: 'Machining', short: 'Machining', x: 680, y: 0, w: 900, h: 520, lead: 'A. Kovač',
    ports: [
      { id: 'B.in', x: 0, y: 260, side: 'l', dir: 'in', peer: 'A' },
      { id: 'B.out', x: 900, y: 185, side: 'r', dir: 'out', peer: 'C' },
      { id: 'B.outG', x: 620, y: 520, side: 'b', dir: 'out', peer: 'G' },
    ],
  },
  {
    id: 'C', name: 'Surface Treatment', short: 'Surface', x: 1720, y: 0, w: 560, h: 520, lead: 'S. Berg',
    ports: [
      { id: 'C.in', x: 0, y: 185, side: 'l', dir: 'in', peer: 'B' },
      { id: 'C.out', x: 560, y: 410, side: 'r', dir: 'out', peer: 'D' },
    ],
  },
  {
    id: 'G', name: 'Motor Shop', short: 'Motors', x: 680, y: 590, w: 780, h: 300, lead: 'T. Eriksson',
    ports: [
      { id: 'G.in', x: 0, y: 165, side: 'l', dir: 'in', peer: 'A' },
      { id: 'G.inB', x: 450, y: 0, side: 't', dir: 'in', peer: 'B' },
      { id: 'G.out', x: 780, y: 165, side: 'r', dir: 'out', peer: 'D' },
    ],
  },
  { id: 'U', name: 'Utilities', short: 'Utilities', x: 1600, y: 590, w: 680, h: 300, lead: 'P. Sandberg', ports: [] },
  {
    id: 'D', name: 'Assembly', short: 'Assembly', x: 1560, y: 990, w: 780, h: 520, lead: 'J. Nyström',
    ports: [
      { id: 'D.inC', x: 780, y: 175, side: 'r', dir: 'in', peer: 'C' },
      { id: 'D.inA', x: 440, y: 0, side: 't', dir: 'in', peer: 'A' },
      { id: 'D.inG', x: 525, y: 0, side: 't', dir: 'in', peer: 'G' },
      { id: 'D.rw', x: 0, y: 175, side: 'l', dir: 'in', peer: 'E' },
      { id: 'D.out', x: 0, y: 370, side: 'l', dir: 'out', peer: 'E' },
    ],
  },
  {
    id: 'E', name: 'Test & Validation', short: 'Test', x: 680, y: 990, w: 740, h: 520, lead: 'L. Ahmadi',
    ports: [
      { id: 'E.in', x: 740, y: 370, side: 'r', dir: 'in', peer: 'D' },
      { id: 'E.rw', x: 740, y: 175, side: 'r', dir: 'out', peer: 'D' },
      { id: 'E.out', x: 0, y: 370, side: 'l', dir: 'out', peer: 'F' },
    ],
  },
  {
    id: 'F', name: 'Packaging & Dispatch', short: 'Dispatch', x: 0, y: 990, w: 540, h: 520, lead: 'K. Holm',
    ports: [
      { id: 'F.in', x: 540, y: 370, side: 'r', dir: 'in', peer: 'E' },
      { id: 'F.out', x: 0, y: 175, side: 'l', dir: 'out', peer: 'CUST' },
    ],
  },
];

// Value of one part as it leaves each station, in SEK. A housing casting arrives worth 310 and is worth
// 1,000 once machined and coated; a finished, tested, packed pump is worth 3,840. This is why the same
// flaw costs more the further it travels: more work has been put into the part it ruins.
const VALUE: Record<string, number> = {
  A1: 1150, A2: 310, A3: 15, A4: 120, A5: 1150,
  B1: 520, B2: 520, B3: 760, B4: 800, B5: 820, B6: 140, B7: 190, B8: 260, B9: 300,
  C1: 840, C2: 960, C3: 990, C4: 1000,
  G1: 900, G2: 1050, G3: 1500, G4: 1560,
  D1: 1180, D2: 1260, D3: 1720, D4: 3400, D5: 3460, D6: 3480,
  E1: 3560, E2: 3640, E3: 3700, E4: 3720, E5: 3560,
  F1: 3740, F2: 3800, F3: 3820, F4: 3840,
};
const GATES = new Set(['A2', 'A3', 'A4', 'B5', 'C4', 'G4', 'D6', 'E1', 'E2', 'E3', 'E4']);
/** What a flaw costs per pump once it has left the plant: a service visit and parts. */
export const FIELD_COST = 1800;
export const PUMP_VALUE = 3840;

const S = (d: Omit<StationDef, 'health' | 'value' | 'gate'> & { health?: number }): StationDef => ({ health: 0.965, value: VALUE[d.id] ?? 0, gate: GATES.has(d.id), ...d });

export const STATIONS: StationDef[] = [
  // A — Goods In & Incoming QC
  S({ id: 'A1', hall: 'A', name: 'Dock Receiving', code: 'RCV-1', kind: 'conveyor', part: 'box', equip: 'dock', x: 100, y: 260, fw: 70, fh: 116, baseline: 0.975, uph: 140, classes: ['ok', 'crushed_carton', 'label_mismatch', 'wet_packaging'] }),
  S({ id: 'A2', hall: 'A', name: 'Castings Incoming QC', code: 'IQC-C', kind: 'conveyor', part: 'casting', equip: 'bench', x: 270, y: 110, fw: 100, fh: 56, baseline: 0.962, uph: 96, classes: ['ok', 'porosity', 'cold_shut', 'flash'] }),
  S({ id: 'A3', hall: 'A', name: 'Seal & O-ring QC', code: 'IQC-S', kind: 'conveyor', part: 'seal', equip: 'bench', x: 270, y: 260, fw: 100, fh: 56, baseline: 0.971, uph: 420, classes: ['ok', 'flash_lip', 'surface_crack', 'durometer_low'] }),
  S({ id: 'A4', hall: 'A', name: 'Bar Stock & Bearing QC', code: 'IQC-B', kind: 'conveyor', part: 'bearing', equip: 'bench', x: 270, y: 410, fw: 100, fh: 56, baseline: 0.968, uph: 180, classes: ['ok', 'raceway_mark', 'corrosion', 'cage_damage'] }),
  S({ id: 'A5', hall: 'A', name: 'Kitting & AGV Dispatch', code: 'KIT-1', kind: 'robot', part: 'box', equip: 'robot', x: 440, y: 260, fw: 86, fh: 96, baseline: 0.978, uph: 160, classes: ['ok', 'kit_incomplete', 'wrong_variant'], label: 'top' }),

  // B — Machining: housing line on top, shaft line below
  S({ id: 'B1', hall: 'B', name: 'CNC Lathe L1', code: 'L1', kind: 'cnc', part: 'housing', equip: 'cnc', x: 110, y: 110, fw: 96, fh: 62, baseline: 0.968, health: 0.958, uph: 48, classes: ['ok', 'chatter_marks', 'bore_oversize', 'burr'] }),
  S({ id: 'B2', hall: 'B', name: 'CNC Lathe M7', code: 'M7', kind: 'cnc', part: 'housing', equip: 'cnc', x: 110, y: 260, fw: 96, fh: 62, baseline: 0.964, health: 0.951, uph: 48, classes: ['ok', 'chatter_marks', 'bore_oversize', 'burr'] }),
  S({ id: 'B3', hall: 'B', name: '5-Axis Mill M3', code: 'M3', kind: 'cnc', part: 'housing', equip: 'mill', x: 280, y: 185, fw: 104, fh: 74, baseline: 0.958, health: 0.962, uph: 92, classes: ['ok', 'tool_mark', 'flatness_dev', 'burr'], label: 'top' }),
  S({ id: 'B4', hall: 'B', name: 'Deburr Robot Cell', code: 'DBR-2', kind: 'robot', part: 'housing', equip: 'robot', x: 450, y: 185, fw: 88, fh: 84, baseline: 0.972, uph: 92, classes: ['ok', 'residual_burr', 'edge_chip'], label: 'top' }),
  S({ id: 'B5', hall: 'B', name: 'CMM Measurement', code: 'CMM-1', kind: 'conveyor', part: 'housing', equip: 'cmm', x: 620, y: 185, fw: 76, fh: 72, baseline: 0.97, health: 0.981, uph: 92, classes: ['ok', 'bore_out_of_tol', 'flatness_dev'], label: 'top' }),
  S({ id: 'B6', hall: 'B', name: 'Shaft Lathe T2', code: 'T2', kind: 'cnc', part: 'housing', equip: 'cnc', x: 110, y: 410, fw: 96, fh: 62, baseline: 0.971, health: 0.966, uph: 110, classes: ['ok', 'taper_error', 'surface_rough', 'burr'] }),
  S({ id: 'B7', hall: 'B', name: 'Induction Hardening', code: 'IH-1', kind: 'thermal', part: 'housing', equip: 'oven', x: 280, y: 410, fw: 104, fh: 56, baseline: 0.966, health: 0.957, uph: 110, classes: ['ok', 'soft_zone', 'overheat', 'quench_crack'] }),
  S({ id: 'B8', hall: 'B', name: 'Cylindrical Grinder G4', code: 'G4', kind: 'cnc', part: 'housing', equip: 'cnc', x: 450, y: 410, fw: 96, fh: 62, baseline: 0.969, health: 0.96, uph: 110, classes: ['ok', 'grinding_burn', 'out_of_round', 'chatter_marks'] }),
  S({ id: 'B9', hall: 'B', name: 'Rotor Balancing', code: 'BAL-1', kind: 'cnc', part: 'impeller', equip: 'test', x: 620, y: 410, fw: 86, fh: 66, baseline: 0.973, health: 0.972, uph: 110, classes: ['ok', 'residual_imbalance', 'runout'] }),

  // C — Surface Treatment
  S({ id: 'C1', hall: 'C', name: 'Wash & Degrease', code: 'WSH-1', kind: 'conveyor', part: 'housing', equip: 'wash', x: 110, y: 185, fw: 96, fh: 66, baseline: 0.976, uph: 92, classes: ['ok', 'oil_residue', 'water_spots'], label: 'top' }),
  S({ id: 'C2', hall: 'C', name: 'Powder Coat Booth', code: 'PCB-2', kind: 'paint', part: 'housing', equip: 'booth', x: 280, y: 185, fw: 100, fh: 78, baseline: 0.957, health: 0.955, uph: 92, classes: ['ok', 'thin_coat', 'orange_peel', 'runs'], label: 'top' }),
  S({ id: 'C3', hall: 'C', name: 'Curing Oven Z3', code: 'OVN-3', kind: 'thermal', part: 'housing', equip: 'oven', x: 450, y: 185, fw: 116, fh: 58, baseline: 0.969, health: 0.96, uph: 92, classes: ['ok', 'under_cure', 'over_cure'], label: 'top' }),
  S({ id: 'C4', hall: 'C', name: 'Coating Inspection', code: 'CI-1', kind: 'conveyor', part: 'housing', equip: 'bench', x: 450, y: 410, fw: 96, fh: 56, baseline: 0.966, uph: 92, classes: ['ok', 'pinholes', 'adhesion_fail', 'thin_coat'] }),

  // G — Motor Shop: the sub-assembly line that feeds the main line
  S({ id: 'G1', hall: 'G', name: 'Stator Winding', code: 'STW-1', kind: 'robot', part: 'bearing', equip: 'robot', x: 110, y: 165, fw: 88, fh: 84, baseline: 0.967, health: 0.953, uph: 90, classes: ['ok', 'crossed_turn', 'insulation_nick', 'lead_misplaced'] }),
  S({ id: 'G2', hall: 'G', name: 'Impregnation & Cure', code: 'IMP-2', kind: 'thermal', part: 'bearing', equip: 'oven', x: 280, y: 165, fw: 110, fh: 58, baseline: 0.972, uph: 90, classes: ['ok', 'resin_void', 'under_cure'] }),
  S({ id: 'G3', hall: 'G', name: 'Rotor–Shaft Press', code: 'RSA-1', kind: 'press', part: 'bearing', equip: 'press', x: 450, y: 165, fw: 80, fh: 64, baseline: 0.974, uph: 90, classes: ['ok', 'rotor_offset', 'press_force_low'] }),
  S({ id: 'G4', hall: 'G', name: 'Motor Test', code: 'MT-1', kind: 'thermal', part: 'pump', equip: 'test', x: 620, y: 165, fw: 96, fh: 68, baseline: 0.976, health: 0.975, uph: 90, classes: ['ok', 'winding_hotspot', 'insulation_fail', 'no_load_current_high'] }),

  // U — Utilities: no product of their own, but every hall depends on them
  S({ id: 'U1', hall: 'U', name: 'Compressed Air', code: 'CMP-1', kind: 'cnc', part: 'housing', equip: 'util', x: 110, y: 165, fw: 100, fh: 70, baseline: 0.995, health: 0.968, uph: 0, classes: ['ok'], machineOnly: true, supplies: 'air' }),
  S({ id: 'U2', hall: 'U', name: 'Coolant Central', code: 'CLN-1', kind: 'cnc', part: 'housing', equip: 'util', x: 280, y: 165, fw: 100, fh: 70, baseline: 0.995, health: 0.961, uph: 0, classes: ['ok'], machineOnly: true, supplies: 'coolant' }),
  S({ id: 'U3', hall: 'U', name: 'Process Cooling', code: 'CHL-1', kind: 'cnc', part: 'housing', equip: 'util', x: 450, y: 165, fw: 100, fh: 70, baseline: 0.995, health: 0.972, uph: 0, classes: ['ok'], machineOnly: true, supplies: 'cooling' }),

  // D — Assembly: the takt line. Motors join at the coupling station.
  S({ id: 'D1', hall: 'D', name: 'Bearing Press', code: 'BP-1', kind: 'press', part: 'bearing', equip: 'press', x: 610, y: 175, fw: 80, fh: 64, baseline: 0.974, uph: 88, classes: ['ok', 'bearing_tilt', 'press_force_low'], label: 'top' }),
  S({ id: 'D2', hall: 'D', name: 'Seal Press S3', code: 'S3', kind: 'press', part: 'seal', equip: 'press', x: 440, y: 175, fw: 80, fh: 64, baseline: 0.971, health: 0.972, uph: 88, classes: ['ok', 'seal_misaligned', 'lip_fold', 'seal_missing'], label: 'top' }),
  S({ id: 'D3', hall: 'D', name: 'Impeller Mount Robot', code: 'IMR-1', kind: 'robot', part: 'impeller', equip: 'robot', x: 270, y: 175, fw: 88, fh: 84, baseline: 0.969, uph: 88, classes: ['ok', 'impeller_offset', 'key_missing'], label: 'top' }),
  S({ id: 'D4', hall: 'D', name: 'Motor Coupling', code: 'MC-2', kind: 'robot', part: 'pump', equip: 'robot', x: 610, y: 370, fw: 88, fh: 84, baseline: 0.972, uph: 88, classes: ['ok', 'coupling_misalign', 'shim_missing'] }),
  S({ id: 'D5', hall: 'D', name: 'Torque Station', code: 'TQ-4', kind: 'press', part: 'housing', equip: 'press', x: 440, y: 370, fw: 80, fh: 64, baseline: 0.975, uph: 88, classes: ['ok', 'under_torque', 'cross_thread'] }),
  S({ id: 'D6', hall: 'D', name: 'Assembly Visual QC', code: 'AVQ-1', kind: 'conveyor', part: 'pump', equip: 'bench', x: 270, y: 370, fw: 96, fh: 58, baseline: 0.967, uph: 88, classes: ['ok', 'missing_fastener', 'label_missing', 'paint_damage'] }),

  // E — Test & Validation: end-of-line cells and the rework loop
  S({ id: 'E1', hall: 'E', name: 'Hydrostatic Leak Test', code: 'LT-1', kind: 'thermal', part: 'pump', equip: 'test', x: 620, y: 370, fw: 100, fh: 70, baseline: 0.973, uph: 88, classes: ['ok', 'shaft_seal_leak', 'flange_leak', 'porosity_leak'] }),
  S({ id: 'E2', hall: 'E', name: 'Performance Test Bench', code: 'PT-2', kind: 'thermal', part: 'pump', equip: 'test', x: 450, y: 370, fw: 100, fh: 70, baseline: 0.966, uph: 88, classes: ['ok', 'flow_deficit', 'motor_hotspot', 'cavitation'] }),
  S({ id: 'E3', hall: 'E', name: 'Vibration & Noise Test', code: 'VN-1', kind: 'cnc', part: 'pump', equip: 'test', x: 280, y: 370, fw: 100, fh: 70, baseline: 0.968, uph: 88, classes: ['ok', 'imbalance', 'bearing_noise', 'resonance'] }),
  S({ id: 'E4', hall: 'E', name: 'Final Visual Inspection', code: 'FVI-1', kind: 'conveyor', part: 'pump', equip: 'bench', x: 110, y: 370, fw: 92, fh: 58, baseline: 0.979, uph: 88, classes: ['ok', 'cosmetic_scratch', 'label_missing', 'loose_cable'] }),
  S({ id: 'E5', hall: 'E', name: 'Rework Cell', code: 'RW-1', kind: 'robot', part: 'pump', equip: 'robot', x: 620, y: 175, fw: 88, fh: 80, baseline: 0.961, uph: 12, classes: ['ok', 'rework_incomplete'], label: 'top' }),

  // F — Packaging & Dispatch
  S({ id: 'F1', hall: 'F', name: 'Label & Serialize', code: 'LBL-1', kind: 'conveyor', part: 'box', equip: 'kiosk', x: 440, y: 370, fw: 80, fh: 56, baseline: 0.982, uph: 86, classes: ['ok', 'label_unreadable', 'serial_mismatch'] }),
  S({ id: 'F2', hall: 'F', name: 'Packing Cell', code: 'PK-2', kind: 'robot', part: 'box', equip: 'robot', x: 270, y: 370, fw: 88, fh: 80, baseline: 0.977, uph: 86, classes: ['ok', 'carton_damage', 'missing_manual'] }),
  S({ id: 'F3', hall: 'F', name: 'Palletizer', code: 'PAL-1', kind: 'robot', part: 'box', equip: 'pallet', x: 270, y: 175, fw: 90, fh: 88, baseline: 0.98, uph: 86, classes: ['ok', 'stack_lean', 'wrap_tear'], label: 'top' }),
  S({ id: 'F4', hall: 'F', name: 'Outbound Dock', code: 'DOCK-2', kind: 'conveyor', part: 'box', equip: 'dock', x: 100, y: 175, fw: 70, fh: 116, baseline: 0.981, uph: 86, classes: ['ok', 'wrong_truck', 'pallet_damage'], label: 'top' }),
];

/** Stations that watch a product with a camera (everything except utilities). */
export const CAMS = STATIONS.filter((s) => !s.machineOnly);

export const FLOWS: FlowDef[] = [
  // A
  { from: 'A.in', to: 'A1' },
  { from: 'A1', to: 'A2', mode: 'hvh', mid: 185 },
  { from: 'A1', to: 'A3' },
  { from: 'A1', to: 'A4', mode: 'hvh', mid: 185 },
  { from: 'A2', to: 'A5', mode: 'hvh', mid: 355 },
  { from: 'A3', to: 'A5' },
  { from: 'A4', to: 'A5', mode: 'hvh', mid: 355 },
  { from: 'A5', to: 'A.outB' },
  { from: 'A5', to: 'A.outD' },
  { from: 'A5', to: 'A.outG', mode: 'hv' },
  // B — housing line
  { from: 'B.in', to: 'B1', mode: 'hvh', mid: 46 },
  { from: 'B.in', to: 'B2' },
  { from: 'B1', to: 'B3', mode: 'hvh', mid: 195 },
  { from: 'B2', to: 'B3', mode: 'hvh', mid: 195 },
  { from: 'B3', to: 'B4' },
  { from: 'B4', to: 'B5' },
  { from: 'B5', to: 'B.out' },
  // B — shaft line
  { from: 'B.in', to: 'B6', mode: 'hvh', mid: 46 },
  { from: 'B6', to: 'B7' },
  { from: 'B7', to: 'B8' },
  { from: 'B8', to: 'B9' },
  { from: 'B9', to: 'B.outG' },
  // C
  { from: 'C.in', to: 'C1' },
  { from: 'C1', to: 'C2' },
  { from: 'C2', to: 'C3' },
  { from: 'C3', to: 'C4' },
  { from: 'C4', to: 'C.out' },
  // G
  { from: 'G.in', to: 'G1' },
  { from: 'G1', to: 'G2' },
  { from: 'G2', to: 'G3' },
  { from: 'G.inB', to: 'G3' },
  { from: 'G3', to: 'G4' },
  { from: 'G4', to: 'G.out' },
  // D
  { from: 'D.inC', to: 'D1' },
  { from: 'D.inA', to: 'D2' },
  { from: 'D1', to: 'D2' },
  { from: 'D2', to: 'D3' },
  { from: 'D3', to: 'D4', mode: 'vhv', mid: 272 },
  { from: 'D.inG', to: 'D4', mode: 'vhv', mid: 272 },
  { from: 'D4', to: 'D5' },
  { from: 'D5', to: 'D6' },
  { from: 'D6', to: 'D.out' },
  { from: 'D.rw', to: 'D3', rework: true },
  // E
  { from: 'E.in', to: 'E1' },
  { from: 'E1', to: 'E2' },
  { from: 'E2', to: 'E3' },
  { from: 'E3', to: 'E4' },
  { from: 'E4', to: 'E.out' },
  { from: 'E1', to: 'E5', rework: true },
  { from: 'E5', to: 'E.rw', rework: true },
  // F
  { from: 'F.in', to: 'F1' },
  { from: 'F1', to: 'F2' },
  { from: 'F2', to: 'F3' },
  { from: 'F3', to: 'F4' },
  { from: 'F4', to: 'F.out' },
];

export const EXTERNALS: ExtDef[] = [
  { id: 'SUP', name: 'Inbound gate', sub: '38 active lots · 14 suppliers', x: -170, y: 260 },
  { id: 'CUST', name: 'Outbound gate', sub: '12,480 pumps in service', x: -170, y: 1165 },
];

export const LINKS: LinkDef[] = [
  { id: 'SUP-A', from: 'SUP', to: 'A.in', pts: [[-126, 260], [0, 260]], label: 'Supplier lots' },
  { id: 'A-B', from: 'A.outB', to: 'B.in', pts: [[540, 260], [680, 260]], label: 'Castings · bar' },
  { id: 'B-C', from: 'B.out', to: 'C.in', pts: [[1580, 185], [1720, 185]], label: 'Housings' },
  { id: 'C-D', from: 'C.out', to: 'D.inC', pts: [[2280, 410], [2400, 410], [2400, 1165], [2340, 1165]], label: 'Coated housings' },
  { id: 'A-G', from: 'A.outG', to: 'G.in', pts: [[500, 520], [500, 755], [680, 755]], label: 'Wire', labelAt: [590, 741] },
  { id: 'B-G', from: 'B.outG', to: 'G.inB', pts: [[1300, 520], [1300, 555], [1130, 555], [1130, 590]], label: 'Shafts', labelAt: [1215, 541] },
  { id: 'G-D', from: 'G.out', to: 'D.inG', pts: [[1460, 755], [1530, 755], [1530, 925], [2085, 925], [2085, 990]], label: 'Motors', labelAt: [1900, 911] },
  { id: 'A-D', from: 'A.outD', to: 'D.inA', pts: [[440, 520], [440, 965], [2000, 965], [2000, 990]], label: 'Seals · bearings · impellers by AGV', labelAt: [1060, 951] },
  { id: 'D-E', from: 'D.out', to: 'E.in', pts: [[1560, 1360], [1420, 1360]], label: 'Assembled' },
  { id: 'E-D', from: 'E.rw', to: 'D.rw', pts: [[1420, 1165], [1560, 1165]], label: 'Rework', rework: true, labelAt: [1490, 1151] },
  { id: 'E-F', from: 'E.out', to: 'F.in', pts: [[680, 1360], [540, 1360]], label: 'Released' },
  { id: 'F-CUST', from: 'F.out', to: 'CUST', pts: [[0, 1165], [-126, 1165]], label: 'Shipments' },
];

/** Utility lines: not material flow, but a fault here reaches every machine that draws on it. */
export interface ServiceDef {
  id: Service;
  from: string; // utility station
  hall: HallId; // the hall it serves
  uses: Equip[]; // which machines in that hall depend on it
  pts: [number, number][];
  label: string;
  labelAt: [number, number];
}

export const SERVICES: ServiceDef[] = [
  { id: 'air', from: 'U1', hall: 'D', uses: ['press', 'robot'], pts: [[1710, 890], [1710, 990]], label: 'air 6.8 bar', labelAt: [1760, 906] },
  { id: 'coolant', from: 'U2', hall: 'B', uses: ['cnc', 'mill'], pts: [[1880, 590], [1880, 555], [1500, 555], [1500, 520]], label: 'coolant', labelAt: [1690, 541] },
  { id: 'cooling', from: 'U3', hall: 'C', uses: ['oven', 'booth'], pts: [[2050, 590], [2050, 520]], label: 'cooling water', labelAt: [2112, 556] },
];

/** The world beyond the fence, seen when zoomed all the way out. */
export interface ChainNode {
  id: string;
  side: 'in' | 'out';
  name: string;
  sub: string;
  x: number;
  y: number;
}

export const CHAIN: ChainNode[] = [
  { id: 'S1', side: 'in', name: 'Foundry', sub: 'housing and impeller castings', x: -1500, y: -200 },
  { id: 'S2', side: 'in', name: 'Steel service centre', sub: 'bar stock for shafts', x: -1500, y: 10 },
  { id: 'S3', side: 'in', name: 'Seal supplier SUP-114', sub: 'EPDM shaft seals, O-rings', x: -1500, y: 220 },
  { id: 'S4', side: 'in', name: 'Bearing supplier', sub: 'deep-groove bearings', x: -1500, y: 430 },
  { id: 'S5', side: 'in', name: 'Electrical supplier', sub: 'copper wire, laminations, drives', x: -1500, y: 640 },
  { id: 'K1', side: 'out', name: 'Water utilities', sub: 'Nordics · 5,140 pumps in service', x: -1500, y: 900 },
  { id: 'K2', side: 'out', name: 'District heating', sub: 'Sweden, Norway · 3,260 pumps', x: -1500, y: 1110 },
  { id: 'K3', side: 'out', name: 'Process industry', sub: 'Germany, Finland · 2,870 pumps', x: -1500, y: 1320 },
  { id: 'K4', side: 'out', name: 'Service partners', sub: 'spares and field repair · 1,210 pumps', x: -1500, y: 1530 },
];

/** What each kind of machine reports about itself. `nom` is healthy, `bad` is failed. */
export interface CompDef {
  key: string;
  name: string;
  unit: string;
  nom: number;
  bad: number;
  dp: number;
}
const comp = (key: string, name: string, unit: string, nom: number, bad: number, dp = 1): CompDef => ({ key, name, unit, nom, bad, dp });
const BELT = [comp('drive', 'Belt drive current', 'A', 2.4, 4.9), comp('cam', 'Camera focus', '%', 97, 61, 0), comp('light', 'Lighting', 'lux', 1180, 640, 0), comp('enc', 'Encoder jitter', 'ms', 0.4, 3.8)];
const ROBOT = [comp('joint', 'Joint 3 torque', '%', 46, 92, 0), comp('grip', 'Gripper vacuum', 'kPa', -82, -44, 0), comp('air', 'Air supply', 'bar', 6.8, 5.6), comp('rep', 'Repeatability', 'mm', 0.03, 0.42, 2)];
const SPINDLE = [comp('spindle', 'Spindle vibration', 'mm/s', 1.8, 6.6), comp('tool', 'Tool life left', '%', 68, 5, 0), comp('coolant', 'Coolant flow', 'l/min', 22, 9, 0), comp('axis', 'Axis load', '%', 41, 88, 0)];
const TESTER = [comp('pres', 'Test pressure', 'bar', 6.0, 4.7), comp('flow', 'Flow meter drift', '%', 0.3, 4.2), comp('cal', 'Days since calibration', 'd', 12, 96, 0), comp('temp', 'Fluid temperature', '°C', 21, 34, 0)];
export const COMPONENTS: Record<Equip, CompDef[]> = {
  dock: BELT,
  bench: BELT,
  kiosk: BELT,
  cnc: SPINDLE,
  mill: SPINDLE,
  robot: ROBOT,
  pallet: ROBOT,
  press: [comp('force', 'Press force', 'kN', 3.2, 2.1, 2), comp('air', 'Air supply', 'bar', 6.8, 5.6), comp('ram', 'Ram position error', 'mm', 0.02, 0.36, 2), comp('cycle', 'Cycle time', 's', 40.9, 52.0)],
  oven: [comp('tc', 'Zone 3 thermocouple', '°C', 200, 214, 0), comp('duty', 'Heater duty', '%', 62, 38, 0), comp('fan', 'Exhaust fan', 'rpm', 1440, 1010, 0), comp('speed', 'Conveyor speed', 'm/min', 1.6, 1.1)],
  booth: [comp('gun', 'Gun current', 'µA', 58, 22, 0), comp('feed', 'Powder feed', 'g/min', 180, 96, 0), comp('air', 'Air supply', 'bar', 6.8, 5.6), comp('filter', 'Filter pressure drop', 'Pa', 210, 640, 0)],
  wash: [comp('bath', 'Bath temperature', '°C', 62, 44, 0), comp('conc', 'Detergent', '%', 3.1, 1.2), comp('pump', 'Pump pressure', 'bar', 4.2, 2.6), comp('filter', 'Filter pressure drop', 'Pa', 180, 590, 0)],
  test: TESTER,
  cmm: [comp('probe', 'Probe repeatability', 'µm', 1.2, 6.8), comp('temp', 'Room temperature', '°C', 20.1, 23.4), comp('cal', 'Days since calibration', 'd', 9, 80, 0), comp('air', 'Air bearing supply', 'bar', 5.5, 4.4)],
  util: [comp('pres', 'Line pressure', 'bar', 6.8, 5.7), comp('temp', 'Discharge temperature', '°C', 78, 106, 0), comp('load', 'Load', '%', 64, 97, 0), comp('filter', 'Intake filter drop', 'mbar', 18, 74, 0)],
};

// ---------------------------------------------------------------------------
// Lookups & geometry helpers
// ---------------------------------------------------------------------------

export const HALL_BY_ID = Object.fromEntries(HALLS.map((h) => [h.id, h])) as Record<HallId, HallDef>;
export const STATION_BY_ID = Object.fromEntries(STATIONS.map((s) => [s.id, s])) as Record<string, StationDef>;
export const EXT_BY_ID = Object.fromEntries(EXTERNALS.map((e) => [e.id, e])) as Record<ExtId, ExtDef>;
export const PORT_BY_ID: Record<string, PortDef & { hall: HallId }> = {};
for (const h of HALLS) for (const p of h.ports) PORT_BY_ID[p.id] = { ...p, hall: h.id };

export const SITE_RECT = { x: -70, y: -50, w: 2540, h: 1610 };
export const PLANT_RECT = { x: -320, y: -80, w: 2840, h: 1700 };
export const CHAIN_RECT = { x: -1960, y: -330, w: 4480, h: 2010 };
export const CELL = { w: 160, h: 140 }; // room each machine has to itself when zoomed right in

export type Pt = { x: number; y: number };

export function stationsOf(hall: HallId) {
  return STATIONS.filter((s) => s.hall === hall);
}

export function worldPos(id: string): Pt {
  const s = STATION_BY_ID[id];
  if (s) {
    const h = HALL_BY_ID[s.hall];
    return { x: h.x + s.x, y: h.y + s.y };
  }
  const p = PORT_BY_ID[id];
  if (p) {
    const h = HALL_BY_ID[p.hall];
    return { x: h.x + p.x, y: h.y + p.y };
  }
  const e = EXT_BY_ID[id as ExtId];
  if (e) return { x: e.x, y: e.y };
  throw new Error(`Unknown node ${id}`);
}

export function hallOfNode(id: string): HallId | null {
  if (STATION_BY_ID[id]) return STATION_BY_ID[id].hall;
  if (PORT_BY_ID[id]) return PORT_BY_ID[id].hall;
  return null;
}

export function hallCenter(h: HallDef): Pt {
  return { x: h.x + h.w / 2, y: h.y + h.h / 2 };
}

export type PathMode = 'auto' | 'hvh' | 'vhv' | 'hv' | 'vh';

export function orthoPoints(a: Pt, b: Pt, mode: PathMode = 'auto', mid?: number): Pt[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dy) < 0.5 || Math.abs(dx) < 0.5) return [a, b];
  let m = mode;
  if (m === 'auto') m = Math.abs(dx) >= Math.abs(dy) ? 'hvh' : 'vhv';
  switch (m) {
    case 'hvh': {
      const mx = mid ?? (a.x + b.x) / 2;
      return [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b];
    }
    case 'vhv': {
      const my = mid ?? (a.y + b.y) / 2;
      return [a, { x: a.x, y: my }, { x: b.x, y: my }, b];
    }
    case 'hv':
      return [a, { x: b.x, y: a.y }, b];
    case 'vh':
      return [a, { x: a.x, y: b.y }, b];
  }
  return [a, b];
}

export function roundedPath(input: Pt[], r = 10): string {
  // drop repeated points: a zero-length segment has no direction to round into
  const pts = input.filter((p, i) => i === 0 || Math.hypot(p.x - input[i - 1].x, p.y - input[i - 1].y) > 0.01);
  if (pts.length < 2) return '';
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const a = { x: p1.x - ((p1.x - p0.x) / l1) * rr, y: p1.y - ((p1.y - p0.y) / l1) * rr };
    const b = { x: p1.x + ((p2.x - p1.x) / l2) * rr, y: p1.y + ((p2.y - p1.y) / l2) * rr };
    d += ` L${a.x},${a.y} Q${p1.x},${p1.y} ${b.x},${b.y}`;
  }
  const last = pts[pts.length - 1];
  d += ` L${last.x},${last.y}`;
  return d;
}

export function polyLength(pts: Pt[]) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return l;
}

export function flowPoints(f: FlowDef): Pt[] {
  return orthoPoints(worldPos(f.from), worldPos(f.to), f.mode ?? 'auto', f.mid !== undefined ? localMid(f) : undefined);
}

// `mid` on flows is given in hall-local coords; translate to world.
function localMid(f: FlowDef) {
  const hall = hallOfNode(f.from) ?? hallOfNode(f.to);
  if (!hall || f.mid === undefined) return f.mid;
  const h = HALL_BY_ID[hall];
  const mode = f.mode ?? 'auto';
  return mode === 'vhv' ? h.y + f.mid : h.x + f.mid;
}

export function linkPoints(l: LinkDef): Pt[] {
  return l.pts.map(([x, y]) => ({ x, y }));
}

// ---------------------------------------------------------------------------
// Graph: downstream propagation (material flow, rework loops excluded)
// ---------------------------------------------------------------------------

const adj: Record<string, string[]> = {};
const radj: Record<string, string[]> = {};
function addEdge(a: string, b: string) {
  (adj[a] ??= []).push(b);
  (radj[b] ??= []).push(a);
}
for (const f of FLOWS) if (!f.rework) addEdge(f.from, f.to);
for (const l of LINKS) if (!l.rework) addEdge(l.from, l.to);
const radjAll: Record<string, string[]> = {};
for (const e of [...FLOWS, ...LINKS]) (radjAll[e.to] ??= []).push(e.from);

function walk(start: string, g: Record<string, string[]>) {
  const seen = new Set<string>();
  const q = [...(g[start] ?? [])];
  while (q.length) {
    const n = q.shift()!;
    if (seen.has(n)) continue;
    seen.add(n);
    for (const m of g[n] ?? []) q.push(m);
  }
  return seen;
}

export const DOWNSTREAM: Record<string, Set<string>> = {};
export const UPSTREAM: Record<string, Set<string>> = {};
for (const s of STATIONS) {
  DOWNSTREAM[s.id] = walk(s.id, adj);
  UPSTREAM[s.id] = walk(s.id, radj);
}

/** Value riding on a conveyor or link: what the part is worth where it came from. */
const valueMemo: Record<string, number> = {};
// Kitting sends different things down each lane, so those lanes carry their own values.
const LANE_VALUE: Record<string, number> = { 'A.outB': 430, 'A.outG': 710, 'A.outD': 205 };
export function valueOfNode(id: string): number {
  if (LANE_VALUE[id] != null) return LANE_VALUE[id];
  if (STATION_BY_ID[id]) return STATION_BY_ID[id].value;
  if (id === 'SUP') return 60;
  if (valueMemo[id] != null) return valueMemo[id];
  valueMemo[id] = 0; // guards the rework loops
  let v = 0;
  for (const n of radjAll[id] ?? []) v = Math.max(v, valueOfNode(n));
  valueMemo[id] = v;
  return v;
}
/** Value carried on the stretch from one node to the next. */
export const edgeValue = (from: string, to: string) => LANE_VALUE[to] ?? valueOfNode(from);
/** Line weight in screen pixels for a part of this value. Square root, so a 3,840 pump is not 60x a casting. */
export const weightOf = (value: number) => 1 + 3.6 * Math.sqrt(Math.max(0, value) / PUMP_VALUE);

// ---------------------------------------------------------------------------
// Throughput: how many parts an hour each conveyor carries
// ---------------------------------------------------------------------------

/** The rework loop moves at the pace of the rework cell. */
const REWORK_UPH = STATION_BY_ID.E5.uph;
const lanesOut = (id: string) => FLOWS.filter((f) => f.from === id && !f.rework);

/**
 * Parts per hour on the conveyor from one node to the next.
 * A machine with one way out sends everything it makes down that belt. Any other lane (in from a
 * hall port, or one branch of a split) carries what the machine it feeds takes in.
 */
export function flowUph(from: string, to: string, rework?: boolean): number {
  if (rework) return REWORK_UPH;
  const a = STATION_BY_ID[from];
  if (a && lanesOut(from).length === 1) return a.uph;
  const b = STATION_BY_ID[to];
  if (b) return b.uph;
  // a branch that leaves the hall carries what the hall on the other side draws from it
  const link = LINKS.find((l) => l.from === to);
  return link ? linkUph(link) : a?.uph ?? 0;
}

/** Parts per hour on a link between halls: what the receiving hall draws, or else what the sending hall ships. */
export function linkUph(l: LinkDef): number {
  if (l.rework) return REWORK_UPH;
  const drawn = lanesOut(l.to).reduce((sum, f) => sum + flowUph(f.from, f.to), 0);
  if (drawn > 0) return drawn;
  return FLOWS.filter((f) => f.to === l.from && !f.rework).reduce((sum, f) => sum + flowUph(f.from, f.to), 0);
}

for (const sv of SERVICES) {
  const users = STATIONS.filter((s) => s.hall === sv.hall && sv.uses.includes(s.equip));
  for (const u of users) {
    DOWNSTREAM[sv.from].add(u.id);
    for (const n of DOWNSTREAM[u.id]) DOWNSTREAM[sv.from].add(n);
    UPSTREAM[u.id].add(sv.from);
  }
}

export const serviceUsers = (sv: ServiceDef) => STATIONS.filter((s) => s.hall === sv.hall && sv.uses.includes(s.equip));

export function directNeighbors(id: string) {
  const resolve = (ids: string[], g: Record<string, string[]>): string[] => {
    const out: string[] = [];
    for (const n of ids) {
      if (STATION_BY_ID[n] || n === 'SUP' || n === 'CUST') out.push(n);
      else out.push(...resolve(g[n] ?? [], g));
    }
    return out;
  };
  return {
    up: [...new Set(resolve(radj[id] ?? [], radj))],
    down: [...new Set(resolve(adj[id] ?? [], adj))],
  };
}

export const HALL_DOWNSTREAM: Record<HallId, Set<HallId | ExtId>> = {} as never;
for (const h of HALLS) {
  const set = new Set<HallId | ExtId>();
  for (const s of stationsOf(h.id)) {
    for (const n of DOWNSTREAM[s.id]) {
      const hh = hallOfNode(n);
      if (hh && hh !== h.id) set.add(hh);
      if (n === 'CUST') set.add('CUST');
    }
  }
  HALL_DOWNSTREAM[h.id] = set;
}

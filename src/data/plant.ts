// ---------------------------------------------------------------------------
// Plant model: a fictional pump manufacturer. Everything here is demo data.
// World coordinates: 1 unit ≈ 0.1 m. Halls hold stations in local coordinates.
// ---------------------------------------------------------------------------

export const ORG = {
  product: 'Inspektor',
  tagline: 'Video-native quality intelligence',
  company: 'Fjällström Pumps AB',
  site: 'Västerås Plant 2',
  workspace: 'prod-quality · eu-north-1',
  catalog: 'fjallstrom_prod.quality',
};

export type HallId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type ExtId = 'SUP' | 'CUST';
export type SceneKind = 'conveyor' | 'cnc' | 'press' | 'robot' | 'thermal' | 'paint';
export type PartKind = 'housing' | 'box' | 'casting' | 'bearing' | 'seal' | 'impeller' | 'pump';
export type Equip =
  | 'dock' | 'bench' | 'cnc' | 'mill' | 'robot' | 'press' | 'oven'
  | 'booth' | 'wash' | 'test' | 'cmm' | 'pallet' | 'kiosk';
export type LabelPos = 'top' | 'bottom' | 'left' | 'right';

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
  baseline: number;
  uph: number;
  classes: string[];
  label?: LabelPos;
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
    id: 'A', name: 'Inbound & Supplier QC', short: 'Inbound', x: 200, y: 90, w: 560, h: 390, lead: 'M. Lindqvist',
    ports: [
      { id: 'A.in', x: 0, y: 195, side: 'l', dir: 'in', peer: 'SUP' },
      { id: 'A.outB', x: 560, y: 140, side: 'r', dir: 'out', peer: 'B' },
      { id: 'A.outD', x: 440, y: 390, side: 'b', dir: 'out', peer: 'D' },
    ],
  },
  {
    id: 'B', name: 'Machining', short: 'Machining', x: 880, y: 90, w: 640, h: 390, lead: 'A. Kovač',
    ports: [
      { id: 'B.in', x: 0, y: 140, side: 'l', dir: 'in', peer: 'A' },
      { id: 'B.out', x: 640, y: 190, side: 'r', dir: 'out', peer: 'C' },
    ],
  },
  {
    id: 'C', name: 'Surface Treatment', short: 'Surface', x: 1640, y: 90, w: 560, h: 390, lead: 'S. Berg',
    ports: [
      { id: 'C.in', x: 0, y: 190, side: 'l', dir: 'in', peer: 'B' },
      { id: 'C.out', x: 470, y: 390, side: 'b', dir: 'out', peer: 'D' },
    ],
  },
  {
    id: 'D', name: 'Assembly', short: 'Assembly', x: 1640, y: 640, w: 560, h: 420, lead: 'J. Nyström',
    ports: [
      { id: 'D.inC', x: 470, y: 0, side: 't', dir: 'in', peer: 'C' },
      { id: 'D.inA', x: 330, y: 0, side: 't', dir: 'in', peer: 'A' },
      { id: 'D.rw', x: 0, y: 110, side: 'l', dir: 'in', peer: 'E' },
      { id: 'D.out', x: 0, y: 290, side: 'l', dir: 'out', peer: 'E' },
    ],
  },
  {
    id: 'E', name: 'Test & Validation', short: 'Test', x: 880, y: 640, w: 640, h: 420, lead: 'L. Ahmadi',
    ports: [
      { id: 'E.in', x: 640, y: 290, side: 'r', dir: 'in', peer: 'D' },
      { id: 'E.rw', x: 640, y: 110, side: 'r', dir: 'out', peer: 'D' },
      { id: 'E.out', x: 0, y: 110, side: 'l', dir: 'out', peer: 'F' },
    ],
  },
  {
    id: 'F', name: 'Packaging & Dispatch', short: 'Dispatch', x: 200, y: 640, w: 560, h: 420, lead: 'K. Holm',
    ports: [
      { id: 'F.in', x: 560, y: 110, side: 'r', dir: 'in', peer: 'E' },
      { id: 'F.out', x: 0, y: 290, side: 'l', dir: 'out', peer: 'CUST' },
    ],
  },
];

const S = (d: StationDef) => d;

export const STATIONS: StationDef[] = [
  // Hall A — Inbound & Supplier QC
  S({ id: 'A1', hall: 'A', name: 'Dock Receiving', code: 'RCV-1', kind: 'conveyor', part: 'box', equip: 'dock', x: 90, y: 195, fw: 80, fh: 130, baseline: 0.975, uph: 140, classes: ['ok', 'crushed_carton', 'label_mismatch', 'wet_packaging'] }),
  S({ id: 'A2', hall: 'A', name: 'Castings Incoming QC', code: 'IQC-C', kind: 'conveyor', part: 'casting', equip: 'bench', x: 250, y: 90, fw: 100, fh: 56, baseline: 0.962, uph: 96, classes: ['ok', 'porosity', 'cold_shut', 'flash'], label: 'top' }),
  S({ id: 'A3', hall: 'A', name: 'Seal & O-ring QC', code: 'IQC-S', kind: 'conveyor', part: 'seal', equip: 'bench', x: 250, y: 195, fw: 100, fh: 56, baseline: 0.971, uph: 420, classes: ['ok', 'flash_lip', 'surface_crack', 'durometer_low'] }),
  S({ id: 'A4', hall: 'A', name: 'Bearing & Motor QC', code: 'IQC-B', kind: 'conveyor', part: 'bearing', equip: 'bench', x: 250, y: 300, fw: 100, fh: 56, baseline: 0.968, uph: 180, classes: ['ok', 'raceway_mark', 'corrosion', 'cage_damage'] }),
  S({ id: 'A5', hall: 'A', name: 'Kitting & AGV Dispatch', code: 'KIT-1', kind: 'robot', part: 'box', equip: 'robot', x: 440, y: 195, fw: 90, fh: 110, baseline: 0.978, uph: 160, classes: ['ok', 'kit_incomplete', 'wrong_variant'], label: 'top' }),

  // Hall B — Machining
  S({ id: 'B1', hall: 'B', name: 'CNC Lathe L1', code: 'L1', kind: 'cnc', part: 'housing', equip: 'cnc', x: 120, y: 95, fw: 96, fh: 66, baseline: 0.968, uph: 48, classes: ['ok', 'chatter_marks', 'bore_oversize', 'burr'], label: 'top' }),
  S({ id: 'B2', hall: 'B', name: 'CNC Lathe M7', code: 'M7', kind: 'cnc', part: 'housing', equip: 'cnc', x: 120, y: 285, fw: 96, fh: 66, baseline: 0.964, uph: 48, classes: ['ok', 'chatter_marks', 'bore_oversize', 'burr'] }),
  S({ id: 'B3', hall: 'B', name: '5-Axis Mill M3', code: 'M3', kind: 'cnc', part: 'housing', equip: 'mill', x: 290, y: 190, fw: 104, fh: 80, baseline: 0.958, uph: 92, classes: ['ok', 'tool_mark', 'flatness_dev', 'burr'] }),
  S({ id: 'B4', hall: 'B', name: 'Deburr Robot Cell', code: 'DBR-2', kind: 'robot', part: 'housing', equip: 'robot', x: 420, y: 190, fw: 88, fh: 88, baseline: 0.972, uph: 92, classes: ['ok', 'residual_burr', 'edge_chip'] }),
  S({ id: 'B5', hall: 'B', name: 'CMM Measurement', code: 'CMM-1', kind: 'conveyor', part: 'housing', equip: 'cmm', x: 550, y: 190, fw: 76, fh: 76, baseline: 0.97, uph: 92, classes: ['ok', 'bore_out_of_tol', 'flatness_dev'] }),

  // Hall C — Surface Treatment
  S({ id: 'C1', hall: 'C', name: 'Wash & Degrease', code: 'WSH-1', kind: 'conveyor', part: 'housing', equip: 'wash', x: 110, y: 190, fw: 96, fh: 70, baseline: 0.976, uph: 92, classes: ['ok', 'oil_residue', 'water_spots'] }),
  S({ id: 'C2', hall: 'C', name: 'Powder Coat Booth', code: 'PCB-2', kind: 'paint', part: 'housing', equip: 'booth', x: 250, y: 190, fw: 100, fh: 84, baseline: 0.957, uph: 92, classes: ['ok', 'thin_coat', 'orange_peel', 'runs'] }),
  S({ id: 'C3', hall: 'C', name: 'Curing Oven Z3', code: 'OVN-3', kind: 'thermal', part: 'housing', equip: 'oven', x: 405, y: 95, fw: 150, fh: 60, baseline: 0.969, uph: 92, classes: ['ok', 'under_cure', 'over_cure'], label: 'top' }),
  S({ id: 'C4', hall: 'C', name: 'Coating Inspection', code: 'CI-1', kind: 'conveyor', part: 'housing', equip: 'bench', x: 470, y: 280, fw: 96, fh: 56, baseline: 0.966, uph: 92, classes: ['ok', 'pinholes', 'adhesion_fail', 'thin_coat'], label: 'left' }),

  // Hall D — Assembly
  S({ id: 'D1', hall: 'D', name: 'Bearing Press', code: 'BP-1', kind: 'press', part: 'bearing', equip: 'press', x: 470, y: 110, fw: 80, fh: 64, baseline: 0.974, uph: 88, classes: ['ok', 'bearing_tilt', 'press_force_low'] }),
  S({ id: 'D2', hall: 'D', name: 'Seal Press S3', code: 'S3', kind: 'press', part: 'seal', equip: 'press', x: 330, y: 110, fw: 80, fh: 64, baseline: 0.971, uph: 88, classes: ['ok', 'seal_misaligned', 'lip_fold', 'seal_missing'] }),
  S({ id: 'D3', hall: 'D', name: 'Impeller Mount Robot', code: 'IMR-1', kind: 'robot', part: 'impeller', equip: 'robot', x: 190, y: 110, fw: 88, fh: 88, baseline: 0.969, uph: 88, classes: ['ok', 'impeller_offset', 'key_missing'], label: 'top' }),
  S({ id: 'D4', hall: 'D', name: 'Motor Coupling', code: 'MC-2', kind: 'robot', part: 'pump', equip: 'robot', x: 470, y: 290, fw: 88, fh: 88, baseline: 0.972, uph: 88, classes: ['ok', 'coupling_misalign', 'shim_missing'] }),
  S({ id: 'D5', hall: 'D', name: 'Torque Station', code: 'TQ-4', kind: 'press', part: 'housing', equip: 'press', x: 330, y: 290, fw: 80, fh: 64, baseline: 0.975, uph: 88, classes: ['ok', 'under_torque', 'cross_thread'] }),
  S({ id: 'D6', hall: 'D', name: 'Assembly Visual QC', code: 'AVQ-1', kind: 'conveyor', part: 'pump', equip: 'bench', x: 190, y: 290, fw: 96, fh: 60, baseline: 0.967, uph: 88, classes: ['ok', 'missing_fastener', 'label_missing', 'paint_damage'] }),

  // Hall E — Test & Validation
  S({ id: 'E1', hall: 'E', name: 'Hydrostatic Leak Test', code: 'LT-1', kind: 'thermal', part: 'pump', equip: 'test', x: 520, y: 290, fw: 100, fh: 72, baseline: 0.973, uph: 88, classes: ['ok', 'shaft_seal_leak', 'flange_leak', 'porosity_leak'] }),
  S({ id: 'E2', hall: 'E', name: 'Performance Test Bench', code: 'PT-2', kind: 'thermal', part: 'pump', equip: 'test', x: 370, y: 290, fw: 100, fh: 72, baseline: 0.966, uph: 88, classes: ['ok', 'flow_deficit', 'motor_hotspot', 'cavitation'] }),
  S({ id: 'E3', hall: 'E', name: 'Vibration & Noise Test', code: 'VN-1', kind: 'cnc', part: 'pump', equip: 'test', x: 220, y: 290, fw: 100, fh: 72, baseline: 0.968, uph: 88, classes: ['ok', 'imbalance', 'bearing_noise', 'resonance'] }),
  S({ id: 'E4', hall: 'E', name: 'Final Visual Inspection', code: 'FVI-1', kind: 'conveyor', part: 'pump', equip: 'bench', x: 220, y: 110, fw: 96, fh: 60, baseline: 0.979, uph: 88, classes: ['ok', 'cosmetic_scratch', 'label_missing', 'loose_cable'], label: 'top' }),
  S({ id: 'E5', hall: 'E', name: 'Rework Cell', code: 'RW-1', kind: 'robot', part: 'pump', equip: 'robot', x: 520, y: 110, fw: 88, fh: 80, baseline: 0.961, uph: 12, classes: ['ok', 'rework_incomplete'], label: 'top' }),

  // Hall F — Packaging & Dispatch
  S({ id: 'F1', hall: 'F', name: 'Label & Serialize', code: 'LBL-1', kind: 'conveyor', part: 'box', equip: 'kiosk', x: 430, y: 110, fw: 80, fh: 56, baseline: 0.982, uph: 86, classes: ['ok', 'label_unreadable', 'serial_mismatch'] }),
  S({ id: 'F2', hall: 'F', name: 'Packing Cell', code: 'PK-2', kind: 'robot', part: 'box', equip: 'robot', x: 280, y: 110, fw: 88, fh: 80, baseline: 0.977, uph: 86, classes: ['ok', 'carton_damage', 'missing_manual'], label: 'top' }),
  S({ id: 'F3', hall: 'F', name: 'Palletizer', code: 'PAL-1', kind: 'robot', part: 'box', equip: 'pallet', x: 280, y: 290, fw: 92, fh: 92, baseline: 0.98, uph: 86, classes: ['ok', 'stack_lean', 'wrap_tear'] }),
  S({ id: 'F4', hall: 'F', name: 'Outbound Dock', code: 'DOCK-2', kind: 'conveyor', part: 'box', equip: 'dock', x: 110, y: 290, fw: 80, fh: 120, baseline: 0.981, uph: 86, classes: ['ok', 'wrong_truck', 'pallet_damage'] }),
];

export const FLOWS: FlowDef[] = [
  // A
  { from: 'A.in', to: 'A1' },
  { from: 'A1', to: 'A2', mode: 'hvh', mid: 170 },
  { from: 'A1', to: 'A3' },
  { from: 'A1', to: 'A4', mode: 'hvh', mid: 170 },
  { from: 'A2', to: 'A5', mode: 'hvh', mid: 345 },
  { from: 'A3', to: 'A5' },
  { from: 'A4', to: 'A5', mode: 'hvh', mid: 345 },
  { from: 'A5', to: 'A.outB', mode: 'hvh', mid: 510 },
  { from: 'A5', to: 'A.outD', mode: 'vh' },
  // B
  { from: 'B.in', to: 'B1', mode: 'hvh', mid: 46 },
  { from: 'B.in', to: 'B2', mode: 'hvh', mid: 46 },
  { from: 'B1', to: 'B3', mode: 'hvh', mid: 205 },
  { from: 'B2', to: 'B3', mode: 'hvh', mid: 205 },
  { from: 'B3', to: 'B4' },
  { from: 'B4', to: 'B5' },
  { from: 'B5', to: 'B.out' },
  // C
  { from: 'C.in', to: 'C1' },
  { from: 'C1', to: 'C2' },
  { from: 'C2', to: 'C3', mode: 'hvh', mid: 315 },
  { from: 'C3', to: 'C4', mode: 'vhv', mid: 190 },
  { from: 'C4', to: 'C.out', mode: 'vh' },
  // D
  { from: 'D.inC', to: 'D1', mode: 'vh' },
  { from: 'D.inA', to: 'D2', mode: 'vh' },
  { from: 'D1', to: 'D2' },
  { from: 'D2', to: 'D3' },
  { from: 'D3', to: 'D4', mode: 'vhv', mid: 200 },
  { from: 'D4', to: 'D5' },
  { from: 'D5', to: 'D6' },
  { from: 'D6', to: 'D.out' },
  { from: 'D.rw', to: 'D3', rework: true },
  // E
  { from: 'E.in', to: 'E1' },
  { from: 'E1', to: 'E2' },
  { from: 'E2', to: 'E3' },
  { from: 'E3', to: 'E4', mode: 'vh' },
  { from: 'E4', to: 'E.out' },
  { from: 'E1', to: 'E5', mode: 'vh', rework: true },
  { from: 'E5', to: 'E.rw', rework: true },
  // F
  { from: 'F.in', to: 'F1' },
  { from: 'F1', to: 'F2' },
  { from: 'F2', to: 'F3', mode: 'vh' },
  { from: 'F3', to: 'F4' },
  { from: 'F4', to: 'F.out' },
];

export const EXTERNALS: ExtDef[] = [
  { id: 'SUP', name: 'Suppliers', sub: '38 active lots · 14 suppliers', x: 70, y: 285 },
  { id: 'CUST', name: 'Customers & Field', sub: '12,480 pumps in service', x: 70, y: 930 },
];

export const LINKS: LinkDef[] = [
  { id: 'SUP-A', from: 'SUP', to: 'A.in', pts: [[116, 285], [200, 285]], label: 'Supplier lots' },
  { id: 'A-B', from: 'A.outB', to: 'B.in', pts: [[760, 230], [880, 230]], label: 'Castings', labelAt: [820, 212] },
  { id: 'B-C', from: 'B.out', to: 'C.in', pts: [[1520, 280], [1640, 280]], label: 'Housings', labelAt: [1580, 262] },
  { id: 'C-D', from: 'C.out', to: 'D.inC', pts: [[2110, 480], [2110, 640]], label: 'Coated', labelAt: [2160, 548] },
  { id: 'A-D', from: 'A.outD', to: 'D.inA', pts: [[640, 480], [640, 560], [1970, 560], [1970, 640]], label: 'Seals · bearings · motors  (AGV lane)', labelAt: [1200, 545] },
  { id: 'D-E', from: 'D.out', to: 'E.in', pts: [[1640, 930], [1520, 930]], label: 'Assembled', labelAt: [1580, 912] },
  { id: 'E-D', from: 'E.rw', to: 'D.rw', pts: [[1520, 750], [1640, 750]], label: 'Rework', rework: true, labelAt: [1580, 732] },
  { id: 'E-F', from: 'E.out', to: 'F.in', pts: [[880, 750], [760, 750]], label: 'Released', labelAt: [820, 732] },
  { id: 'F-CUST', from: 'F.out', to: 'CUST', pts: [[200, 930], [116, 930]], label: 'Shipments' },
];

// ---------------------------------------------------------------------------
// Lookups & geometry helpers
// ---------------------------------------------------------------------------

export const HALL_BY_ID = Object.fromEntries(HALLS.map((h) => [h.id, h])) as Record<HallId, HallDef>;
export const STATION_BY_ID = Object.fromEntries(STATIONS.map((s) => [s.id, s])) as Record<string, StationDef>;
export const EXT_BY_ID = Object.fromEntries(EXTERNALS.map((e) => [e.id, e])) as Record<ExtId, ExtDef>;
export const PORT_BY_ID: Record<string, PortDef & { hall: HallId }> = {};
for (const h of HALLS) for (const p of h.ports) PORT_BY_ID[p.id] = { ...p, hall: h.id };

export const PLANT_RECT = { x: -40, y: 20, w: 2290, h: 1090 };
export const SITE_RECT = { x: 150, y: 40, w: 2090, h: 1060 };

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

export function roundedPath(pts: Pt[], r = 10): string {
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

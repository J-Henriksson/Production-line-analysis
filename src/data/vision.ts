// What the proposed vision workflow says and shows, written out for the demo.
//
// Nothing here is computed by a model. The guide's "Every node is a camera with a model behind it"
// section (docs/guide.md) describes the design: three kinds of camera check chosen by what makes the flaw visible,
// a vision-language model (VLM) that compares a flagged part with the approved reference, an
// operator who confirms or corrects the label, and a detector retrained on the reviewed examples.
// This file is the script for that: per defect class, which check sees it and what the VLM would
// say about it; per equipment type, what each check looks at.

import type { StationDef } from './plant';

export type CheckKind = 'motion' | 'detect' | 'measure';

export const CHECK_KINDS: { id: CheckKind; label: string; model: string }[] = [
  { id: 'motion', label: 'Motion', model: 'V-JEPA 2 + classifier' },
  { id: 'detect', label: 'Known defect', model: 'YOLOv8' },
  { id: 'measure', label: 'Measurement', model: 'OpenCV' },
];

/** Per defect class: the check that sees it, and the difference from the approved reference in words. */
const FLAWS: Record<string, [CheckKind, string]> = {
  // receiving and shipping
  crushed_carton: ['detect', 'The lower left corner of the carton is pushed in about 3 cm and the side panel is creased. The reference carton has square corners and flat panels.'],
  label_mismatch: ['detect', 'The part number printed on the label does not match the one on the delivery note in the reference. The barcode block is also in a different position.'],
  wet_packaging: ['detect', 'A darker, mottled band runs along the bottom third of the carton, which reads as moisture. The reference carton is evenly coloured.'],
  wrong_truck: ['detect', 'The dock door number in view does not match the door on the shipping label. The reference shows the pallet at the door its label names.'],
  pallet_damage: ['detect', 'One deck board on the near side of the pallet is split and the load sits lower at that corner. The reference pallet has all boards intact.'],
  carton_damage: ['detect', 'The top flap is torn along the tape line and the corner is dented. The reference carton is closed flat with an unbroken tape seam.'],
  missing_manual: ['detect', 'The pocket on top of the foam insert is empty. In the reference the folded manual sits in that pocket before the carton is closed.'],
  stack_lean: ['measure', 'The top two layers sit about 4 cm off the pallet edge on the right, so the stack leans. The reference stack is flush on all four sides.'],
  wrap_tear: ['detect', 'The stretch wrap is open in a vertical tear about a hand wide on the near face. The reference wrap is continuous from pallet to top layer.'],
  label_unreadable: ['detect', 'The lower half of the data-matrix code is smeared and the serial text under it is faint. The reference label has sharp, full-contrast print.'],
  serial_mismatch: ['detect', 'The serial on the label ends differently from the serial engraved on the nameplate next to it. In the reference the two match.'],
  // incoming inspection
  porosity: ['detect', 'A cluster of small dark pits is visible on the flange face near the bolt circle. The reference casting has a closed, even surface there.'],
  cold_shut: ['detect', 'A thin seam runs across the wall where two flows met without fusing. The reference casting shows no line in that area.'],
  flash: ['detect', 'A fin of excess metal stands along the parting line. On the reference part the parting line is trimmed flush.'],
  flash_lip: ['detect', 'A thin skirt of excess rubber hangs from the sealing lip over about a quarter of the circumference. The reference lip has a clean edge.'],
  surface_crack: ['detect', 'A hairline crack runs radially across the sealing face. The reference surface is unbroken.'],
  durometer_low: ['measure', 'Under the test probe the seal deforms further than the reference and springs back more slowly, which reads as softer rubber.'],
  raceway_mark: ['detect', 'A short bright line crosses the raceway at about four o\'clock. The reference raceway has an even, unmarked finish.'],
  corrosion: ['detect', 'Brown spotting is visible on the outer ring near the stamp. The reference bearing is uniformly bright.'],
  cage_damage: ['detect', 'One cage pocket is bent inward and the ball in it sits out of line with its neighbours. The reference cage is evenly spaced.'],
  kit_incomplete: ['detect', 'The O-ring position in the kit tray is empty. The reference tray has all seven positions filled.'],
  wrong_variant: ['detect', 'The impeller in the tray has six vanes; the reference for this order shows the five-vane variant.'],
  // machining
  chatter_marks: ['detect', 'A regular pattern of fine bands runs around the turned surface, about 1 mm apart. The reference surface is evenly matt with no banding.'],
  bore_oversize: ['measure', 'The bore edge sits outside the reference outline by a visible margin all the way round, so the bore is larger than the drawing.'],
  burr: ['detect', 'A raised edge of metal remains on the bore exit. On the reference part that edge is broken clean.'],
  tool_mark: ['detect', 'A single arc-shaped scratch crosses the milled face where the cutter dwelled. The reference face shows only the regular feed pattern.'],
  flatness_dev: ['measure', 'The reflected light line bends across the face instead of running straight, which reads as a face that is not flat. The reference line is straight.'],
  residual_burr: ['detect', 'A burr is still standing on the inner edge of the port after deburring. The reference edge is smooth all round.'],
  edge_chip: ['detect', 'A small piece is missing from the outer edge at the top of the housing. The reference edge is continuous.'],
  bore_out_of_tol: ['measure', 'The probe path shows the bore narrower on one axis than on the other. The reference trace is a round outline inside the tolerance band.'],
  taper_error: ['measure', 'The shaft outline narrows toward the right end more than the reference outline does.'],
  surface_rough: ['detect', 'The turned surface scatters light unevenly and shows visible feed lines. The reference shaft has a smooth, uniform sheen.'],
  soft_zone: ['detect', 'The heat tint is paler in a band near the shoulder, which reads as a zone that did not reach temperature. The reference tint is even along the journal.'],
  overheat: ['detect', 'The surface near the coil is dark blue to grey rather than straw-coloured. The reference shows an even straw tint.'],
  quench_crack: ['detect', 'A fine crack starts at the keyway corner and runs along the shaft. The reference keyway corner is clean.'],
  grinding_burn: ['detect', 'A brownish discoloured patch is visible on the ground journal. The reference journal is uniformly bright.'],
  out_of_round: ['measure', 'The gap between the part and the gauge varies as the part turns, wider at two opposite points. On the reference the gap stays constant.'],
  residual_imbalance: ['measure', 'The marker on the rotor settles at the same angle on every spin, which reads as a heavy spot. The reference rotor stops at random angles.'],
  runout: ['measure', 'The shaft end traces a visible circle as it turns instead of spinning on the spot. The reference shaft end stays still.'],
  // coating
  oil_residue: ['detect', 'An iridescent film is visible in the pocket below the flange after washing. The reference part is dry and matt there.'],
  water_spots: ['detect', 'Ring-shaped drying marks are scattered over the top face. The reference face is clean and even.'],
  thin_coat: ['detect', 'The base metal shows through along the fin edges, where the coat is lighter than on the flats. The reference is evenly covered, edges included.'],
  orange_peel: ['detect', 'The coated face has a coarse, dimpled texture that breaks up reflections. The reference coat is smooth and reflects a clean line.'],
  runs: ['detect', 'Two sagging drips have formed below the upper edge. The reference coat is level with no sags.'],
  under_cure: ['detect', 'The coat is glossier and slightly darker than the reference and shows a faint fingerprint-like mark where it was handled, which reads as not fully cured.'],
  over_cure: ['detect', 'The coat has yellowed and lost gloss compared with the reference, most clearly on the thin sections.'],
  pinholes: ['detect', 'Several pinpoint holes are visible in the coat on the flat near the port. The reference coat is closed.'],
  adhesion_fail: ['detect', 'A flake of coating has lifted at the edge of the cross-cut and bare metal shows under it. On the reference the cut edges are intact.'],
  // motor line
  crossed_turn: ['motion', 'In the last layer one turn is laid across its neighbours instead of beside them. In the reference cycle every turn lands in sequence.'],
  insulation_nick: ['detect', 'The enamel is scraped through on one wire where it leaves the slot, and copper shows. The reference wire is evenly coated.'],
  lead_misplaced: ['motion', 'The lead-out wire is routed over the end turn rather than through its guide. The reference cycle places it in the guide.'],
  resin_void: ['detect', 'A dull, unfilled patch is visible between two coils where resin did not flow. The reference winding is glossy throughout.'],
  rotor_offset: ['motion', 'The rotor stops about 1.5 mm short of the shoulder at the end of the press stroke. In the reference cycle it seats against the shoulder.'],
  press_force_low: ['measure', 'The press tool stops higher than in the reference at the end of its stroke, so the part is not pressed fully home.'],
  winding_hotspot: ['detect', 'One coil group shows clearly warmer than the others in the thermal picture. The reference winding heats evenly.'],
  insulation_fail: ['detect', 'A dark track is visible on the slot liner at the end of the stack. The reference liner is clean and unmarked.'],
  no_load_current_high: ['measure', 'The current trace on the test display sits above the reference band for the whole run-up.'],
  // assembly
  bearing_tilt: ['motion', 'The bearing enters the seat at a slight angle and is still proud on one side when the tool retracts. In the reference cycle it goes in square and flush.'],
  seal_misaligned: ['motion', 'The seal lip sits off-axis on the left: about 2 mm of the lip stands proud of the bore, where the reference shows it flush with the housing face all the way round.'],
  lip_fold: ['motion', 'As the press comes down the sealing lip rolls inward on the lower side and stays folded under. In the reference cycle the lip stays facing outward.'],
  seal_missing: ['detect', 'The bore is empty: bare aluminium is visible where the reference shows the black seal seated in the housing.'],
  impeller_offset: ['motion', 'The impeller is seated about 1 mm high on the shaft and the gap to the housing is uneven. In the reference cycle it drops fully onto the shoulder.'],
  key_missing: ['detect', 'The keyway on the shaft is empty. The reference shows the key in place before the impeller goes on.'],
  coupling_misalign: ['motion', 'The two coupling halves meet with a visible step on the upper side. In the reference cycle they close flush.'],
  shim_missing: ['detect', 'There is no shim under the right-hand motor foot; the reference shows a shim at each of the four feet.'],
  under_torque: ['measure', 'The driver stops turning earlier than in the reference on the third fastener, and the bolt head stands slightly higher than its neighbours.'],
  cross_thread: ['motion', 'The third fastener goes in at a tilt and the driver stalls after about two turns. In the reference cycle it runs straight down to the flange.'],
  missing_fastener: ['detect', 'One of the four cover screws is absent at the lower right; the hole is open. The reference shows all four.'],
  label_missing: ['detect', 'The rating plate area on the motor housing is bare. The reference has the plate fixed there.'],
  paint_damage: ['detect', 'A scratch through the coat down to metal runs across the housing side. The reference surface is unmarked.'],
  // test
  shaft_seal_leak: ['detect', 'A bead of water has formed at the shaft exit and a track runs down the housing below it. The reference stays dry at the seal under pressure.'],
  flange_leak: ['detect', 'Moisture is visible along the lower edge of the flange joint. The reference joint is dry all round.'],
  porosity_leak: ['detect', 'Fine droplets are sweating through the casting wall below the discharge port. The reference wall stays dry.'],
  flow_deficit: ['measure', 'The flow gauge settles below the reference mark at the rated speed.'],
  motor_hotspot: ['detect', 'The thermal picture shows a hot patch on one side of the motor housing. The reference warms evenly.'],
  cavitation: ['motion', 'A stream of bubbles forms at the inlet sight glass and comes and goes with the pump speed. The reference inlet runs clear.'],
  imbalance: ['measure', 'The pump body shakes visibly once per revolution on the test stand. The reference pump sits still at the same speed.'],
  bearing_noise: ['motion', 'The housing shows a fine, irregular shudder on run-down that the reference does not, which matches a rough bearing.'],
  resonance: ['motion', 'At one point in the run-up the whole assembly swings widely for about a second, then settles. The reference passes that speed without the swing.'],
  cosmetic_scratch: ['detect', 'A light scratch about 3 cm long crosses the coated housing near the nameplate. The reference surface is clean.'],
  loose_cable: ['detect', 'The motor cable hangs free of its clip under the terminal box. The reference shows it held in the clip.'],
  rework_incomplete: ['detect', 'The reworked joint still shows the old sealant bead on one side. The reference joint is clean with a single new bead.'],
};

export interface Flaw {
  kind: CheckKind;
  says: string;
}

/** What the VLM would say about a part flagged with this class. A class the script does not know reads generically. */
export const flawOf = (cls: string): Flaw => {
  const f = FLAWS[cls];
  return f
    ? { kind: f[0], says: f[1] }
    : { kind: 'detect', says: `The flagged area differs from the approved reference in a way that matches ${cls.replace(/_/g, ' ')}. Everything else on the part agrees with the reference.` };
};

/** Per equipment type: what each kind of check looks at, and the feature a measurement tracks. */
const LOOKS: Record<string, { motion: string; detect: string; measure: [what: string, nominal: number, tol: number, unit: string, dp: number] }> = {
  dock: { motion: 'how the load comes off the truck', detect: 'carton, label and wrap on each pallet', measure: ['pallet overhang', 0, 25, 'mm', 0] },
  bench: { motion: 'how the part is turned under the light', detect: 'surface flaws on the part', measure: ['part outline against the drawing', 0, 0.4, 'mm', 2] },
  robot: { motion: 'how the gripper places the part', detect: 'every item present and in its place', measure: ['placement offset', 0, 0.8, 'mm', 2] },
  cnc: { motion: 'how the chip comes off the tool', detect: 'surface finish after the cut', measure: ['diameter at the gauge line', 62, 0.03, 'mm', 3] },
  mill: { motion: 'how the cutter enters the pocket', detect: 'marks on the milled face', measure: ['pocket depth', 18.5, 0.05, 'mm', 2] },
  cmm: { motion: 'the probe path over the part', detect: 'part seated on its fixture', measure: ['bore diameter', 62, 0.02, 'mm', 3] },
  oven: { motion: 'how the parts travel through the zone', detect: 'colour and gloss as parts leave', measure: ['surface temperature at exit', 185, 8, '°C', 0] },
  wash: { motion: 'how the spray covers the part', detect: 'residue left after drying', measure: ['dry-off time', 42, 6, 's', 0] },
  booth: { motion: 'how the gun passes over the part', detect: 'runs, texture and bare edges', measure: ['coat thickness', 80, 15, 'µm', 0] },
  press: { motion: 'how the part goes in as the press comes down', detect: 'part present and seated', measure: ['press tool travel', 42, 0.5, 'mm', 1] },
  test: { motion: 'how the unit behaves through the test', detect: 'leaks and hot spots under load', measure: ['reading against the test limit', 100, 5, '%', 1] },
  kiosk: { motion: 'how the label is applied', detect: 'label present and readable', measure: ['label position', 0, 2, 'mm', 1] },
  pallet: { motion: 'how each layer is set down', detect: 'wrap and carton condition', measure: ['stack lean', 0, 15, 'mm', 0] },
};
const LOOKS_DEFAULT = LOOKS.bench;

export const looksOf = (def: StationDef) => LOOKS[def.equip] ?? LOOKS_DEFAULT;

/** Which of a station's defect classes each kind of check covers. */
export function coverage(def: StationDef): Record<CheckKind, string[]> {
  const out: Record<CheckKind, string[]> = { motion: [], detect: [], measure: [] };
  for (const c of def.classes.slice(1)) out[flawOf(c).kind].push(c);
  return out;
}

/** A repeatable number in 0..1 for a station and a counter, so a part looks the same each time it is shown. */
export function pick(id: string, n: number, channel = 0) {
  let h = 2166136261 ^ channel;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ n, 2654435761);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** The work instruction a station's reference pictures belong to. */
export const workInstruction = (def: StationDef) => `WI-${def.code}-${String(10 + Math.floor(pick(def.id, 0, 11) * 30)).padStart(3, '0')}`;

/** Reviewed examples a station starts the shift with. The same figure as "Model in production" quotes. */
export const REVIEWED_BASE = 312;
/** A new detector version is trained each time this many reviewed examples have been added. */
export const RETRAIN_EVERY = 5;
/** How far into the current batch a station is when the shift starts. */
export const BATCH_START = 3;
/** Hours of unlabelled line video the shared encoder was adapted on. */
export const FOOTAGE_HOURS = 1240;

// Which line-camera feed each station shows, with its start offset and mirroring.

export type FeedKey =
  | 'dock' | 'bench' | 'robot' | 'robot-2' | 'lathe' | 'mill' | 'cmm' | 'wash' | 'paint'
  | 'press' | 'assembly' | 'assembly-2' | 'packaging' | 'thermal-oven' | 'thermal-test';

export interface FeedDef {
  key: FeedKey;
  flip?: boolean;
  offset?: number; // seconds into the loop
}

const F = (key: FeedKey, offset = 0, flip = false): FeedDef => ({ key, offset, flip });

export const FEEDS: Record<string, FeedDef> = {
  A1: F('dock'),
  A2: F('bench'),
  A3: F('bench', 3.5, true),
  A4: F('bench', 6),
  A5: F('robot'), // cassettes moved between racks
  B1: F('lathe'),
  B2: F('lathe', 4, true),
  B3: F('mill'),
  B4: F('robot-2'),
  B5: F('cmm'),
  B6: F('lathe', 7),
  B7: F('thermal-oven', 5, true),
  B8: F('mill', 5, true),
  B9: F('cmm', 4, true),
  C1: F('wash'),
  C2: F('paint'),
  C3: F('thermal-oven'),
  C4: F('paint', 5, true),
  G1: F('assembly-2', 3), // a wound stator in its housing
  G2: F('thermal-oven', 2),
  G3: F('press', 4),
  G4: F('thermal-test', 2),
  D1: F('assembly', 5, true),
  D2: F('assembly'), // a seal seated in an aluminium housing under a press tool
  D3: F('robot-2', 4, true),
  D4: F('assembly-2', 0, true),
  D5: F('assembly-2', 6),
  D6: F('bench', 8),
  E1: F('thermal-test'),
  E2: F('thermal-test', 5, true),
  E3: F('assembly', 7.5, true),
  E4: F('bench', 2, true),
  E5: F('press'),
  F1: F('packaging'),
  F2: F('packaging', 4, true),
  F3: F('robot', 6, true),
  F4: F('dock', 4, true),
};

export interface FeedMeta {
  key: string;
  duration?: number;
  desc?: string;
  title?: string;
  author?: string;
  source?: string;
  license?: string;
  subject?: { x: number; y: number; w: number; h: number };
}

let manifest: Promise<Record<string, FeedMeta>> | null = null;

/** Clip metadata written next to the footage. Missing file is fine. */
export function feedManifest() {
  manifest ??= fetch(`${import.meta.env.BASE_URL}feeds/manifest.json`)
    .then((r) => (r.ok ? r.json() : []))
    .then((list: FeedMeta[]) => Object.fromEntries(list.map((m) => [m.key, m])))
    .catch(() => ({}));
  return manifest;
}

/** A clip or its poster. `small` is the half-size copy of the clip, frame for frame the same, for a tile on the camera wall. */
export const feedUrl = (key: FeedKey, ext: 'mp4' | 'jpg', small = false) => `${import.meta.env.BASE_URL}feeds/${key}${small && ext === 'mp4' ? '-sm' : ''}.${ext}`;

/** One tracked part in a clip: `[t, x, y, w, h]` keys (clip seconds, then a box as shares of the frame), drawn from the first key to the last. */
export interface ClipObject {
  keys: [number, number, number, number, number][];
  /** Where on the part a flaw is marked, as shares of the part's own box. */
  spot?: [number, number, number, number];
}
/** Where the part is in a clip, frame by frame, and the clip times at which each new part's stretch begins. */
export interface ClipTrack {
  units: number[];
  objects: ClipObject[];
  /** Units whose footage itself shows a marked defect. They play for the parts the station flags, the others for the parts it passes. */
  flaw?: number[];
}

let tracks: Promise<Record<string, ClipTrack>> | null = null;

/** Part tracks written next to the footage. A clip without one falls back to following the motion in the picture. */
export function feedTracks() {
  tracks ??= fetch(`${import.meta.env.BASE_URL}feeds/tracks.json`)
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return tracks;
}

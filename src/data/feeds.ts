// Which recorded line camera each station plays. Clips live in public/feeds
// (real factory footage, see public/feeds/CREDITS.md). Several stations share
// a clip, so each gets its own start offset and mirroring to tell them apart.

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
  A4: F('assembly-2', 2),
  A5: F('robot'), // cassettes moved between racks
  B1: F('lathe'),
  B2: F('lathe', 4, true),
  B3: F('mill'),
  B4: F('robot-2'),
  B5: F('cmm'),
  C1: F('wash'),
  C2: F('paint'),
  C3: F('thermal-oven'),
  C4: F('paint', 5, true),
  D1: F('assembly', 5, true),
  D2: F('assembly'), // a seal seated in an aluminium housing under a press tool
  D3: F('robot-2', 4, true),
  D4: F('assembly-2', 0, true),
  D5: F('assembly-2', 6),
  D6: F('bench', 6),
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

export const feedUrl = (key: FeedKey, ext: 'mp4' | 'jpg') => `${import.meta.env.BASE_URL}feeds/${key}.${ext}`;

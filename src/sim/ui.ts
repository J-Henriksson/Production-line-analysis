import { create } from 'zustand';
import type { HallId } from '../data/plant';

/** The four altitudes of the map, from the supply chain down to one machine. */
export type Level = 'chain' | 'plant' | 'floor' | 'machine';
export const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: 'chain', label: 'Supply chain', hint: 'who feeds the plant and who it ships to' },
  { id: 'plant', label: 'Plant', hint: 'halls and what flows between them' },
  { id: 'floor', label: 'Line', hint: 'stations and conveyors' },
  { id: 'machine', label: 'Machine', hint: 'camera, product and components' },
];
export type Page = 'plant' | 'ripple' | 'plan' | 'architecture' | 'report';
/** A phone-sized window: one column, sheets cover the map. */
export const isNarrow = () => window.matchMedia('(max-width: 760px)').matches;

export type Media = 'camera' | 'model';
export type Theme = 'light' | 'dark';
const savedTheme = (): Theme => {
  const q = new URLSearchParams(location.search).get('theme');
  if (q === 'dark' || q === 'light') return q;
  try {
    return localStorage.getItem('inspektor-theme') === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
};

const PAGES: Page[] = ['plant', 'ripple', 'plan', 'architecture', 'report'];
export const pageFromHash = (): Page => {
  const h = location.hash.replace(/^#\/?/, '') as Page;
  return PAGES.includes(h) ? h : 'plant';
};

interface UIState {
  page: Page;
  selected: string | null;
  investigating: string | null;
  supportOpen: boolean;
  agentOpen: boolean;
  scenariosOpen: boolean;
  railOpen: boolean; // phones: whether the summary panel under the map is expanded
  level: Level;
  focusHall: HallId | null;
  focusStation: string | null; // the machine under the centre of the view at machine level
  pins: boolean; // numbered ripple pins on the map
  media: Media;
  theme: Theme;
  hover: { id: string; x: number; y: number } | null;
  setPage: (p: Page) => void;
  select: (id: string | null) => void;
  investigate: (id: string | null) => void;
  setSupport: (v: boolean) => void;
  setAgent: (v: boolean) => void;
  setScenarios: (v: boolean) => void;
  setRailOpen: (v: boolean) => void;
  setLevel: (l: Level, hall: HallId | null, station?: string | null) => void;
  setPins: (v: boolean) => void;
  setMedia: (m: Media) => void;
  setTheme: (t: Theme) => void;
  setHover: (h: UIState['hover']) => void;
}

export const useUI = create<UIState>((set, get) => ({
  page: pageFromHash(),
  selected: null,
  investigating: null,
  supportOpen: false,
  agentOpen: false,
  scenariosOpen: false,
  railOpen: false,
  level: 'plant',
  focusHall: null,
  focusStation: null,
  pins: true,
  media: 'camera',
  theme: savedTheme(),
  hover: null,
  setPage: (page) => {
    if (location.hash !== `#/${page}`) history.replaceState(null, '', `${location.pathname}${location.search}#/${page}`);
    set({ page, hover: null });
  },
  select: (id) => set({ selected: id, supportOpen: id ? false : get().supportOpen, agentOpen: id ? false : get().agentOpen }),
  investigate: (id) => set({ investigating: id }),
  setSupport: (v) => set({ supportOpen: v, selected: v ? null : get().selected, agentOpen: v ? false : get().agentOpen }),
  setAgent: (v) => set({ agentOpen: v, selected: v ? null : get().selected, supportOpen: v ? false : get().supportOpen }),
  setScenarios: (v) => set({ scenariosOpen: v }),
  setRailOpen: (v) => set({ railOpen: v }),
  setLevel: (level, focusHall, focusStation = null) => {
    const s = get();
    if (s.level !== level || s.focusHall !== focusHall || s.focusStation !== focusStation) set({ level, focusHall, focusStation });
  },
  setPins: (pins) => set({ pins }),
  setMedia: (media) => set({ media }),
  setTheme: (theme) => {
    try {
      localStorage.setItem('inspektor-theme', theme);
    } catch {
      /* private mode: the choice just will not persist */
    }
    set({ theme });
  },
  setHover: (hover) => set({ hover }),
}));

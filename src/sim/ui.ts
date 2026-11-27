import { create } from 'zustand';
import type { HallId } from '../data/plant';

export type Level = 'plant' | 'floor';
export type Page = 'plant' | 'ripple' | 'architecture';
export type Media = 'camera' | 'model';

const PAGES: Page[] = ['plant', 'ripple', 'architecture'];
export const pageFromHash = (): Page => {
  const h = location.hash.replace(/^#\/?/, '') as Page;
  return PAGES.includes(h) ? h : 'plant';
};

interface UIState {
  page: Page;
  selected: string | null;
  investigating: string | null;
  supportOpen: boolean;
  scenariosOpen: boolean;
  level: Level;
  focusHall: HallId | null;
  pins: boolean; // numbered ripple pins on the map
  media: Media;
  hover: { id: string; x: number; y: number } | null;
  setPage: (p: Page) => void;
  select: (id: string | null) => void;
  investigate: (id: string | null) => void;
  setSupport: (v: boolean) => void;
  setScenarios: (v: boolean) => void;
  setLevel: (l: Level, hall: HallId | null) => void;
  setPins: (v: boolean) => void;
  setMedia: (m: Media) => void;
  setHover: (h: UIState['hover']) => void;
}

export const useUI = create<UIState>((set, get) => ({
  page: pageFromHash(),
  selected: null,
  investigating: null,
  supportOpen: false,
  scenariosOpen: false,
  level: 'plant',
  focusHall: null,
  pins: true,
  media: 'camera',
  hover: null,
  setPage: (page) => {
    if (location.hash !== `#/${page}`) history.replaceState(null, '', `${location.pathname}${location.search}#/${page}`);
    set({ page, hover: null });
  },
  select: (id) => set({ selected: id, supportOpen: id ? false : get().supportOpen }),
  investigate: (id) => set({ investigating: id }),
  setSupport: (v) => set({ supportOpen: v, selected: v ? null : get().selected }),
  setScenarios: (v) => set({ scenariosOpen: v }),
  setLevel: (level, focusHall) => {
    const s = get();
    if (s.level !== level || s.focusHall !== focusHall) set({ level, focusHall });
  },
  setPins: (pins) => set({ pins }),
  setMedia: (media) => set({ media }),
  setHover: (hover) => set({ hover }),
}));

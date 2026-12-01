// The operator's review of flagged parts: each confirmed, corrected or dismissed label, and the
// parts a new-part screening has sent to review. Kept for the session, like the rest of the demo.

import { create } from 'zustand';

export type Verdict = 'confirmed' | 'corrected' | 'false-alarm';

export interface Review {
  station: string;
  serial: string;
  /** The label the image is saved with: the suggested one, the operator's own, or the station's "ok" class. */
  label: string;
  verdict: Verdict;
}

interface ReviewState {
  log: Review[];
  /** Per station: parts a new-part screening has put in the review queue. */
  screened: Record<string, number>;
  add: (r: Review) => void;
  screen: (station: string, flagged: number) => void;
}

export const useReview = create<ReviewState>((set) => ({
  log: [],
  screened: {},
  add: (r) => set((s) => ({ log: [...s.log, r] })),
  screen: (station, flagged) => set((s) => ({ screened: { ...s.screened, [station]: (s.screened[station] ?? 0) + flagged } })),
}));

/** How many parts this station's operator has reviewed this session. */
export const useReviewed = (station: string) => useReview((s) => s.log.reduce((n, r) => n + (r.station === station ? 1 : 0), 0));

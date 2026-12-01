// What a person has changed in the report before it goes out: the wording of a passage, remarks
// of their own, and which sections are in it.
//
// Only words can be written over. Figures, the tables of readings and the chart stay as measured,
// and the report says at the foot of each page how many passages were written by hand.
//
// The changes are kept while the app is open and are gone after a reload, so a report never
// starts out with somebody's old wording in it.

import { create } from 'zustand';

export interface Edit {
  /** What the passage says now. */
  text: string;
  /** What the reading said when this was written, so a later reading that says something else can be pointed out. */
  base: string;
}

/** Everything the layout needs to know about what was changed. */
export interface Edits {
  /** By passage. A remark is a passage the reading has nothing to say in. */
  edits: Record<string, Edit>;
  /** Sections left out, by section. */
  hidden: Record<string, true>;
}

export const UNEDITED: Edits = { edits: {}, hidden: {} };

interface EditState extends Edits {
  /** The report is being written on: passages are shaded on the page and can be clicked. */
  editing: boolean;
  setEditing: (on: boolean) => void;
  /** Write over a passage. Writing nothing, or what the reading says anyway, takes the change away. */
  write: (key: string, text: string, base: string) => void;
  restore: (key: string) => void;
  /** Leave a section out of the report, or put it back. */
  leaveOut: (id: string, out: boolean) => void;
  restoreAll: () => void;
}

export const useReportEdits = create<EditState>((set, get) => ({
  ...UNEDITED,
  editing: false,
  setEditing: (editing) => set({ editing }),
  write: (key, text, base) => {
    const edits = { ...get().edits };
    if (!text.trim() || text.trim() === base.trim()) delete edits[key];
    else edits[key] = { text, base };
    set({ edits });
  },
  restore: (key) => {
    const edits = { ...get().edits };
    delete edits[key];
    set({ edits });
  },
  leaveOut: (id, out) => {
    const hidden = { ...get().hidden };
    if (out) hidden[id] = true;
    else delete hidden[id];
    set({ hidden });
  },
  restoreAll: () => set({ edits: {}, hidden: {} }),
}));

// Hand-drawn 16 px glyphs: square caps, 1.4 stroke, nothing decorative.
const P: Record<string, string> = {
  close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
  plus: 'M8 3v10M3 8h10',
  minus: 'M3 8h10',
  fit: 'M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10',
  right: 'M3 8h9.5M9 4.5L12.5 8 9 11.5',
  up: 'M8 13V3.5M4.5 7L8 3.5 11.5 7',
  down: 'M8 3v9.5M4.5 9L8 12.5 11.5 9',
  out: 'M5 11l6-6M6 5h5v5',
  check: 'M3 8.5l3.2 3.2L13 4.8',
  play: 'M5 3.5v9l7.5-4.5z',
  pause: 'M5 3.5v9M11 3.5v9',
  reset: 'M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3',
  camera: 'M2 5h8.5v6H2zM10.5 7l3.5-2v6l-3.5-2',
  cube: 'M8 1.8l5.5 3.1v6.2L8 14.2l-5.5-3.1V4.9zM2.5 4.9L8 8l5.5-3.1M8 8v6.2',
  expand: 'M9.5 2.5h4v4M13.5 2.5l-5 5M6.5 13.5h-4v-4M2.5 13.5l5-5',
  pin: 'M8 14s4-3.8 4-7.2A4 4 0 0 0 4 6.8C4 10.2 8 14 8 14zM8 5.3v3',
  send: 'M2.5 8h10M8.5 4l4 4-4 4',
  doc: 'M4 2h5.5L12 4.5V14H4zM9.5 2v2.5H12M6 8h4M6 10.5h4',
  layers: 'M8 2.5l6 3-6 3-6-3zM2 8.5l6 3 6-3M2 11.5l6 3 6-3',
  search: 'M7 2.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 0 0 0-9zM10.4 10.4l3.1 3.1',
  still: 'M2.5 3.5h11v9h-11zM2.5 10.5l3-3 2.5 2.5 2-2 3.5 3.5',
  gauge: 'M2.5 11.5a5.5 5.5 0 0 1 11 0M8 11.5l3-4.5M2.5 11.5h11',
  wave: 'M1.5 8h2l1.5-4.5 2.5 9 2-6.5 1.5 3.5 1-1.5h2.5',
  eye: 'M1.5 8s2.5-4 6.5-4 6.5 4 6.5 4-2.5 4-6.5 4-6.5-4-6.5-4zM8 6.3a1.7 1.7 0 1 0 0 3.4a1.7 1.7 0 0 0 0-3.4z',
  off: 'M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11zM4.1 4.1l7.8 7.8',
  pen: 'M2.5 13.5l.8-3.4 7.7-7.7 2.6 2.6-7.7 7.7zM9.3 4.1l2.6 2.6',
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 14 }: { name: IconName; size?: number }) {
  return (
    <svg className="ic" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="square" strokeLinejoin="miter" aria-hidden>
      <path d={P[name]} />
    </svg>
  );
}

/** The mark: a true ring with one small flaw on it. */
export function Mark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="var(--ink)" strokeWidth="2" />
      <circle cx="15.3" cy="4.7" r="2.6" fill="var(--red)" stroke="var(--sheet)" strokeWidth="1.2" />
    </svg>
  );
}

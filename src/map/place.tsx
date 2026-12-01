// How a piece of the drawing is tied to the zoom. See `Placing` in camera.ts.
import { useCallback, type ReactNode } from 'react';
import { camera, type Fade } from './camera';

type Ref = (el: SVGElement | null) => (() => void) | undefined;
/** Several of the camera's refs on one group. Make it once, outside the component, so it is the same ref on every render. */
export const refs = (...all: Ref[]): Ref => (el) => {
  if (!el) return undefined;
  const offs = all.map((r) => r(el));
  return () => offs.forEach((off) => off?.());
};

/** A group whose inner units are screen pixels, anchored at a plant position. */
export function Scr({ x, y, className, children, onClick, sheet, card, fade }: { x: number; y: number; className?: string; children: ReactNode; onClick?: (e: React.MouseEvent) => void; sheet?: boolean; card?: boolean; fade?: Fade }) {
  const kind = card ? 'card' : sheet ? 'sheet' : 'label';
  // the camera writes the transform (and the opacity, for a group that fades), so React is given none to write over them
  const ref = useCallback(
    (el: SVGGElement | null) => {
      if (!el) return undefined;
      const unplace = camera.place(el, x, y, kind);
      const unfade = fade ? camera.fades[fade](el) : undefined;
      return () => {
        unplace();
        unfade?.();
      };
    },
    [x, y, kind, fade],
  );
  return (
    <g ref={ref} className={`scr ${className ?? ''}`} onClick={onClick}>
      {children}
    </g>
  );
}

/** A group drawn in plant units: the only kind the zoom scales. Nothing with lettering goes in one. */
export function World({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <g ref={camera.world} className={className}>
      {children}
    </g>
  );
}

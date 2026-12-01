import { createContext, useContext, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { NARROW_QUERY, REDUCED_MOTION_QUERY, readingLine, useMediaQuery } from './media';

/*
 * How a list opens what is chosen in it. Where there is room, a pane beside the list shows it, as an editor does; where
 * there is none, it drops down under its row, one at a time. The list's own width decides, so the same list opens the
 * same way on every page that has room for it, on the console and on the public site alike.
 */

export type DetailLayout = 'split' | 'dropdown';

/** The way the DetailSplit around a list opens its details, which only DetailSplit provides. */
export const DetailLayoutContext = createContext<DetailLayout | undefined>(undefined);

/** The way details open here: the way of the DetailSplit around, and a drop-down on every narrow screen. */
export function useDetailLayout(): DetailLayout {
  const layout = useContext(DetailLayoutContext);
  return useMediaQuery(NARROW_QUERY) ? 'dropdown' : layout ?? 'split';
}

/**
 * Brings the row a dropped-down detail belongs to to the top of the window, below the nav, once the detail appears, so
 * the detail has the room under it: `rowOf` names that row from the detail's element. A reader who asks for less
 * motion is taken there at once.
 */
export function useBringToTop<Element extends HTMLElement>(rowOf: (element: Element) => globalThis.Element | null) {
  const ref = useRef<Element>(null);
  const reduceMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  const bring = useEffectEvent(() => {
    const row = ref.current && rowOf(ref.current);
    if (!row) {
      throw new Error('a dropped-down detail renders by its row before its layout effect runs');
    }
    window.scrollTo({ top: row.getBoundingClientRect().top + window.scrollY - readingLine(), behavior: reduceMotion ? 'auto' : 'smooth' });
  });
  useLayoutEffect(() => bring(), []);
  return ref;
}

import { useLayoutEffect, type RefObject } from 'react';

/**
 * Keeps where an element starts in its `--foot-top`, so its height can end at the window's foot wherever it starts, as
 * the window resizes and what stands above it moves. A pane that stays in view as the page scrolls is measured from
 * the window's top, again as the page scrolls; anything else is measured from the page's top, so it ends at the
 * window's foot while the page is scrolled to its top and the page does not grow as it scrolls.
 */
export function useWindowFoot(element: RefObject<HTMLElement | null>, active: boolean, from: 'window' | 'page') {
  useLayoutEffect(() => {
    const target = element.current;
    if (!active || !target) {
      return undefined;
    }
    const measure = () => {
      const top = target.getBoundingClientRect().top + (from === 'page' ? window.scrollY : 0);
      target.style.setProperty('--foot-top', `${top}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener('resize', measure);
    if (from === 'window') {
      document.addEventListener('scroll', measure, { capture: true, passive: true });
    }
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      document.removeEventListener('scroll', measure, { capture: true });
    };
  }, [element, active, from]);
}

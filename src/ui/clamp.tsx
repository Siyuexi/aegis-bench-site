import { clsx } from 'clsx';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './clamp.module.css';
import { IconButton } from './controls';
import { ChevronIcon } from './icons';

/**
 * Text kept to one line where a pane squeezes it, ending in an ellipsis; when it does not fit, an icon beside it opens
 * the whole text in place and folds it back. Text that fits shows whole, with no icon.
 */
export function ClampedText({ children, className }: { children: ReactNode; className?: string }) {
  const { t } = useTranslation();
  const text = useRef<HTMLSpanElement>(null);
  const [whole, setWhole] = useState(false);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const element = text.current;
    if (!element) {
      throw new Error('the text to clamp renders before its layout effect runs');
    }
    const measure = () => setCut(element.scrollWidth > element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <span className={clsx(styles.clamped, className)}>
      <span ref={text} className={styles.text} data-whole={whole ? '' : undefined}>{children}</span>
      {(cut || whole) && (
        <IconButton label={t(whole ? 'ui.showLine' : 'ui.showWhole')} expanded={whole} variant="quiet" size="small" className={styles.toggle} onClick={() => setWhole(!whole)}>
          <ChevronIcon />
        </IconButton>
      )}
    </span>
  );
}

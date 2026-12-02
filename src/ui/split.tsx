import { useRef, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from './controls';
import { DetailLayoutContext, useBringToTop, useDetailLayout, type DetailLayout } from './detailLayout';
import { CloseIcon } from './icons';
import { ResizeHandle } from './resizer';
import styles from './split.module.css';
import { useStoredSize } from './storedSize';
import { useWidth } from './useWidth';
import { useWindowFoot } from './windowFoot';

/** Where the browser keeps the width the reader gave the list beside a detail pane; every such list shares it. */
export const LIST_WIDTH_KEY = 'aegis.detail.listWidth';

/** The list's width at first, the least it narrows to, and the least the detail pane keeps beside it, in pixels. */
const LIST_WIDTH = 400;
const LIST_MIN = 280;
const DETAIL_MIN = 320;

/**
 * A list beside the detail of what is chosen in it. With nothing chosen the list takes the whole width; choosing a row
 * opens a pane beside it that stays in view and scrolls on its own, so reading the detail does not move the list: the
 * pane reaches from its top to the window's foot, and the wheel scrolls whichever of the two the pointer is over. A
 * handle between them sizes the list, as in an editor, and the browser keeps the size; the pane's close button, like
 * choosing the row again, gives the list back its width. Where details drop down instead, the list's rows open them in
 * place with DropdownDetail and no pane is drawn: on a narrow screen, and wherever the split is too narrow to hold both.
 */
export function DetailSplit({ list, title, detail, onClose }: { list: ReactNode; title: ReactNode; detail: ReactNode | undefined; onClose: () => void }) {
  const { t } = useTranslation();
  const [split, splitWidth] = useWidth<HTMLDivElement>();
  const widest = splitWidth > 0 ? Math.max(LIST_MIN, splitWidth - DETAIL_MIN) : Number.POSITIVE_INFINITY;
  const [width, setWidth] = useStoredSize(LIST_WIDTH_KEY, LIST_WIDTH, LIST_MIN, widest);
  const roomy = splitWidth === 0 || splitWidth >= LIST_MIN + DETAIL_MIN;
  const layout: DetailLayout = useDetailLayout() === 'split' && roomy ? 'split' : 'dropdown';
  const open = layout === 'split' && detail !== undefined;
  const pane = useRef<HTMLElement>(null);
  useWindowFoot(pane, open, 'window');
  return (
    <DetailLayoutContext value={layout}>
    <div ref={split} className={styles.split} data-open={open ? '' : undefined} style={{ '--list-width': `${width}px` } as CSSProperties}>
      <div className={styles.list}>{list}</div>
      {open && (
        <>
          <ResizeHandle
            label={t('ui.resizeList')} size={width} min={LIST_MIN} max={widest} grows="end"
            onResize={setWidth} onReset={() => setWidth(LIST_WIDTH)}
          />
          <aside ref={pane} className={styles.detail} aria-label={t('ui.detailPane')}>
            <header className={styles.head}>
              <span className="t-label">{title}</span>
              <IconButton label={t('ui.closeDetail')} variant="quiet" size="small" onClick={onClose}><CloseIcon /></IconButton>
            </header>
            <div className={styles.body}>{detail}</div>
          </aside>
        </>
      )}
    </div>
    </DetailLayoutContext>
  );
}

/**
 * The detail of an open row, dropped down under it where details drop down; where they open in a pane beside the list
 * it draws nothing. Opening it brings its row to the top of the window. `role` names the box where the list is a table.
 */
export function DropdownDetail({ open, role, children }: { open: boolean; role?: string; children: ReactNode }) {
  const dropdown = useDetailLayout() === 'dropdown';
  return open && dropdown ? <DroppedDown role={role}>{children}</DroppedDown> : null;
}

function DroppedDown({ role, children }: { role?: string; children: ReactNode }) {
  const box = useBringToTop<HTMLDivElement>(element => role ? element.parentElement?.parentElement ?? null : element.parentElement);
  const detail = <div ref={box} className={styles.dropdown}>{children}</div>;
  return role ? <div role={role}>{detail}</div> : detail;
}

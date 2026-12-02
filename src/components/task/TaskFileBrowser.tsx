import { clsx } from 'clsx';
import { Suspense, useDeferredValue, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { FileTag, TableRowPage, TableRowQuery, TaskFile } from '../../api/types';
import type { TableReadingView } from '../../routes/tables';
import { Loading, Tag } from '../../ui/content';
import { ChevronIcon, IconButton, MoreButton } from '../../ui/controls';
import { useDetailLayout } from '../../ui/detailLayout';
import { Hint, InfoHint } from '../../ui/hint';
import { CloseIcon } from '../../ui/icons';
import { ResizeHandle } from '../../ui/resizer';
import { SourceFile } from '../../ui/source';
import { DropdownDetail, LIST_WIDTH_KEY } from '../../ui/split';
import { useStoredSize } from '../../ui/storedSize';
import { useWidth } from '../../ui/useWidth';
import { useWindowFoot } from '../../ui/windowFoot';
import { HuggingFaceBoundary, HuggingFaceLink } from '../run/HuggingFace';
import { directoriesHolding, formatSize, nameOf, type BrowsedEntry, type DirectoryPages } from './files';
import { TableFile } from './TableFile';
import styles from './TaskFileBrowser.module.css';

/** The tree's width beside an open file at first, the least it narrows to, and the least the file keeps beside it, in pixels. */
const TREE_WIDTH = 336;
const TREE_MIN = 240;
const FILE_MIN = 320;

/** Where the browser reads a task's directory from: the public site's or the console's API, each with its own hooks. */
export interface TaskFileSource {
  useDirectory: (directory: string) => DirectoryPages;
  useFile: (path: string) => TaskFile;
  useRows: (query: TableRowQuery) => TableRowPage;
}

/** Where a page shows a task's file, and its table read as given; the address the browser's links and controls go to. */
export type TaskFileAddress = (file: string, reading: Partial<TableReadingView>) => string;

/** What the tree needs to draw an entry and to report a choice; a file opened where files drop down opens under its row. */
interface Tree {
  source: TaskFileSource;
  open: string | undefined;
  dropdown: boolean;
  expanded: ReadonlySet<string>;
  onToggle: (directory: string) => void;
  onOpen: (file: string | undefined) => void;
  reading: TableReadingView;
  addressOf: TaskFileAddress;
}

/**
 * A task's Harbor directory. With no file open the tree takes the whole width; opening a file puts it beside the tree,
 * which the reader sizes by dragging the edge between them, as in an editor. Opening the file again or closing it gives
 * the tree its width back; on a narrow screen the file drops down under its row. The directories that hold the open file
 * start expanded; `className` sizes the browser for the page it sits in, and `about` explains the directory beneath
 * its tree. A task whose files are kept on Hugging Face links its directory there. A file read as a table is read as
 * the page's address says, and `addressOf` writes the address of another reading or another file.
 */
export function TaskFileBrowser({ source, open, onOpen, reading, addressOf, about, huggingFaceUrl, className }: {
  source: TaskFileSource; open: string | undefined; onOpen: (file: string | undefined) => void; reading: TableReadingView; addressOf: TaskFileAddress;
  about: string; huggingFaceUrl?: string; className?: string;
}) {
  const { t } = useTranslation();
  // The open file stays in view until the next one arrives.
  const shown = useDeferredValue(open);
  const dropdown = useDetailLayout() === 'dropdown';
  const [browser, browserWidth] = useWidth<HTMLDivElement>();
  useWindowFoot(browser, true, 'page');
  const widest = browserWidth > 0 ? Math.max(TREE_MIN, browserWidth - FILE_MIN) : Number.POSITIVE_INFINITY;
  const [treeWidth, setTreeWidth] = useStoredSize(LIST_WIDTH_KEY, TREE_WIDTH, TREE_MIN, widest);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(open === undefined ? [] : directoriesHolding(open)));
  const tree: Tree = {
    source, open, dropdown, expanded, onOpen, reading, addressOf,
    onToggle: directory => setExpanded(current => {
      const next = new Set(current);
      if (!next.delete(directory)) {
        next.add(directory);
      }
      return next;
    }),
  };
  const beside = shown !== undefined && !dropdown;
  return (
    <div ref={browser} className={clsx(styles.browser, className)} data-open={beside ? '' : undefined} style={{ '--tree-width': `${treeWidth}px` } as CSSProperties}>
      <nav className={styles.tree} aria-label={t('tasks.tree')}>
        <div className={styles.scroll}>
          <Suspense fallback={<Loading />}>
            <DirectoryEntries tree={tree} directory="" />
          </Suspense>
        </div>
        <div className={styles.about}>
          <p className={styles.format}>
            <span className="t-micro c-faint">{t('tasks.format')}</span>
            <InfoHint label={t('ui.about', { subject: t('tasks.format') })}>{about}</InfoHint>
          </p>
          {huggingFaceUrl && <HuggingFaceLink about={t('tasks.huggingFace')} url={huggingFaceUrl} />}
        </div>
      </nav>
      {beside && (
        <>
          <ResizeHandle label={t('ui.resizeList')} size={treeWidth} min={TREE_MIN} max={widest} grows="end" onResize={setTreeWidth} onReset={() => setTreeWidth(TREE_WIDTH)} />
          <section className={styles.viewer} aria-label={t('tasks.file')}>
            <HuggingFaceBoundary resetKey={shown}>
              <Suspense fallback={<Loading />}>
                <FileView source={source} path={shown} reading={reading} addressOf={addressOf} onClose={() => onOpen(undefined)} />
              </Suspense>
            </HuggingFaceBoundary>
          </section>
        </>
      )}
    </div>
  );
}

/** A directory's entries a page at a time, with the directories the reader opened drawn beneath them. */
export function DirectoryEntries({ tree, directory }: { tree: Tree; directory: string }) {
  const { t } = useTranslation();
  const { entries, total, loadingMore, loadMore } = tree.source.useDirectory(directory);
  return (
    <ul className={styles.entries}>
      {entries.map(entry => (
        <li key={entry.path}>
          <EntryRow tree={tree} entry={entry} />
          {entry.kind === 'directory' && !entry.mark?.closed && tree.expanded.has(entry.path) && (
            <Suspense fallback={<Loading />}>
              <DirectoryEntries tree={tree} directory={entry.path} />
            </Suspense>
          )}
          {tree.dropdown && (
            <DropdownDetail open={entry.path === tree.open}>
              <HuggingFaceBoundary resetKey={entry.path}>
                <Suspense fallback={<Loading />}>
                  <FileView source={tree.source} path={entry.path} reading={tree.reading} addressOf={tree.addressOf} />
                </Suspense>
              </HuggingFaceBoundary>
            </DropdownDetail>
          )}
        </li>
      ))}
      {entries.length < total && (
        <li><MoreButton className={styles.more} label={t('tasks.loadMore', { shown: entries.length, total })} loading={loadingMore} onClick={loadMore} /></li>
      )}
    </ul>
  );
}

/** An entry's row: a directory opens and closes, a file opens beside the tree and closes again, a closed entry only says why. */
export function EntryRow({ tree, entry }: { tree: Tree; entry: BrowsedEntry }) {
  const directory = entry.kind === 'directory';
  const closed = entry.mark?.closed ?? false;
  const expanded = directory && tree.expanded.has(entry.path);
  const current = entry.path === tree.open;
  return (
    <button
      type="button"
      className={clsx(styles.entry, directory && styles.directory)}
      disabled={closed}
      aria-expanded={directory && !closed ? expanded : undefined}
      aria-current={current ? 'true' : undefined}
      onClick={() => (directory ? tree.onToggle(entry.path) : tree.onOpen(current ? undefined : entry.path))}
    >
      <span className={styles.chevron}>{directory && !closed && <ChevronIcon />}</span>
      <span className={clsx(styles.name, 't-small')}>{nameOf(entry.path)}{directory && '/'}</span>
      <span className={styles.aside}>
        <FileTags tags={entry.tags} />
        {entry.mark && <Tag dashed>{entry.mark.label}</Tag>}
        {entry.size !== undefined && <span className="t-micro c-faint">{formatSize(entry.size)}</span>}
      </span>
    </button>
  );
}

/** The tags a task gives a file or directory, each saying what it means when the reader rests on it; a partial tag lists what it holds. */
export function FileTags({ tags }: { tags: FileTag[] }) {
  const { t } = useTranslation();
  return tags.map(tag => (
    <Hint key={`${tag.name}:${tag.label}`} content={tag.partial ? <span className={styles.lines}>{t('tasks.partialAbout', { name: tag.name })}{'\n'}{tag.about}</span> : tag.about}>
      <span className={styles.tag}>
        <Tag accent={tag.tone === 'accent'} dashed={tag.tone === 'dashed' || tag.partial}>
          {tag.partial ? t('tasks.partialTag', { name: tag.name }) : t('tasks.tag', { name: tag.name, label: tag.label })}
        </Tag>
      </span>
    </Hint>
  ));
}

/**
 * A file as it is, with its tags and size: its text, numbered and coloured by its language, of which a long file shows
 * its start, or its table. Beside the tree it carries a close button.
 */
export function FileView({ source, path, reading, addressOf, onClose }: {
  source: TaskFileSource; path: string; reading: TableReadingView; addressOf: TaskFileAddress; onClose?: () => void;
}) {
  const { t } = useTranslation();
  const file = source.useFile(path);
  const kind = file.table ? `${t('tasks.asTable')} · ${t('tasks.tableSize', { rows: file.table.rows.toLocaleString(), columns: file.table.columns.length })}` : undefined;
  return (
    <div className={styles.file}>
      <header className={styles.fileHead}>
        <span className={styles.filePath}><span className="t-mono">{file.path}</span><FileTags tags={file.tags} /></span>
        <span className={clsx(styles.fileKind, 't-micro c-faint')}>{formatSize(file.size)}{kind && ` · ${kind}`}</span>
        {onClose && <IconButton label={t('ui.closeDetail')} variant="quiet" size="small" onClick={onClose}><CloseIcon /></IconButton>}
      </header>
      {file.truncated && <p className="t-micro c-faint">{t('tasks.truncated')}</p>}
      {file.table && <TableFile source={source} path={file.path} table={file.table} reading={reading} addressOf={addressOf} />}
      {!file.table && (file.text === undefined ? <p className="t-small c-faint">{t('tasks.binary')}</p> : <SourceFile path={file.path} text={file.text} />)}
    </div>
  );
}

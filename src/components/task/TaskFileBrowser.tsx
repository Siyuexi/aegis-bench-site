import { clsx } from 'clsx';
import { Suspense, useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { FileTag, TableRowPage, TableRowQuery, TaskFile } from '../../api/types';
import type { TableReadingView } from '../../routes/tables';
import { CodeView } from '../../ui/code';
import { Loading, Tag } from '../../ui/content';
import { ChevronIcon, MoreButton } from '../../ui/controls';
import { languageOf } from '../../ui/highlight';
import { Hint, InfoHint } from '../../ui/hint';
import { HuggingFaceBoundary, HuggingFaceLink } from '../run/HuggingFace';
import { directoriesHolding, formatSize, nameOf, type BrowsedEntry, type DirectoryPages } from './files';
import { TableFile } from './TableFile';
import styles from './TaskFileBrowser.module.css';

/** Where the browser reads a task's directory from: the public site's or the console's API, each with its own hooks. */
export interface TaskFileSource {
  useDirectory: (directory: string) => DirectoryPages;
  useFile: (path: string) => TaskFile;
  useRows: (query: TableRowQuery) => TableRowPage;
}

/** Where a page shows a task's file, and its table read as given; the address the browser's links and controls go to. */
export type TaskFileAddress = (file: string, reading: Partial<TableReadingView>) => string;

/** What the tree needs to draw an entry and to report a choice. */
interface Tree {
  source: TaskFileSource;
  open: string;
  expanded: ReadonlySet<string>;
  onToggle: (directory: string) => void;
  onOpen: (file: string) => void;
}

/**
 * A task's Harbor directory: its tree on one side, the open file on the other. The directories that hold the open file
 * start expanded; `className` sizes the browser for the page it sits in, and `about` explains the directory beneath
 * its tree. A task whose files are kept on Hugging Face links its directory there. A file read as a table is read as
 * the page's address says, and `addressOf` writes the address of another reading or another file.
 */
export function TaskFileBrowser({ source, open, onOpen, reading, addressOf, about, huggingFaceUrl, className }: {
  source: TaskFileSource; open: string; onOpen: (file: string) => void; reading: TableReadingView; addressOf: TaskFileAddress; about: string;
  huggingFaceUrl?: string; className?: string;
}) {
  const { t } = useTranslation();
  // The open file stays in view until the next one arrives.
  const shown = useDeferredValue(open);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(directoriesHolding(open)));
  const tree: Tree = {
    source, open, expanded, onOpen,
    onToggle: directory => setExpanded(current => {
      const next = new Set(current);
      if (!next.delete(directory)) {
        next.add(directory);
      }
      return next;
    }),
  };
  return (
    <div className={clsx(styles.browser, className)}>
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
      <section className={styles.viewer} aria-label={t('tasks.file')}>
        <HuggingFaceBoundary resetKey={shown}>
          <Suspense fallback={<Loading />}>
            <FileView source={source} path={shown} reading={reading} addressOf={addressOf} />
          </Suspense>
        </HuggingFaceBoundary>
      </section>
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
        </li>
      ))}
      {entries.length < total && (
        <li><MoreButton className={styles.more} label={t('tasks.loadMore', { shown: entries.length, total })} loading={loadingMore} onClick={loadMore} /></li>
      )}
    </ul>
  );
}

/** An entry's row: a directory opens and closes, a file opens in the viewer, a closed entry only says why. */
export function EntryRow({ tree, entry }: { tree: Tree; entry: BrowsedEntry }) {
  const directory = entry.kind === 'directory';
  const closed = entry.mark?.closed ?? false;
  const expanded = directory && tree.expanded.has(entry.path);
  return (
    <button
      type="button"
      className={clsx(styles.entry, directory && styles.directory)}
      disabled={closed}
      aria-expanded={directory && !closed ? expanded : undefined}
      aria-current={entry.path === tree.open ? 'true' : undefined}
      onClick={() => (directory ? tree.onToggle(entry.path) : tree.onOpen(entry.path))}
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

/** A file as it is, with its tags and size: its text, numbered and coloured by its language, of which a long file shows its start, or its table. */
export function FileView({ source, path, reading, addressOf }: { source: TaskFileSource; path: string; reading: TableReadingView; addressOf: TaskFileAddress }) {
  const { t } = useTranslation();
  const file = source.useFile(path);
  const kind = file.table ? `${t('tasks.asTable')} · ${t('tasks.tableSize', { rows: file.table.rows.toLocaleString(), columns: file.table.columns.length })}` : undefined;
  return (
    <div className={styles.file}>
      <header className={styles.fileHead}>
        <span className={styles.filePath}><span className="t-mono">{file.path}</span><FileTags tags={file.tags} /></span>
        <span className={clsx(styles.fileKind, 't-micro c-faint')}>{formatSize(file.size)}{kind && ` · ${kind}`}</span>
      </header>
      {file.truncated && <p className="t-micro c-faint">{t('tasks.truncated')}</p>}
      {file.table && <TableFile source={source} path={file.path} table={file.table} reading={reading} addressOf={addressOf} />}
      {!file.table && (file.text === undefined ? <p className="t-small c-faint">{t('tasks.binary')}</p> : <CodeView text={file.text} language={languageOf(file.path)} />)}
    </div>
  );
}

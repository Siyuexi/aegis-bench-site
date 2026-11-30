import { useTranslation } from 'react-i18next';
import { CodeBox, LineText } from './code';
import { languageOf, useHighlightedLines } from './highlight';
import { MinusIcon, PlusIcon } from './icons';
import styles from './patch.module.css';
import { patchFilesOf, type PatchFile } from './patchRows';

/**
 * A unified diff as a code review shows it: file headers faint, hunk headers on a tint, added and removed lines on green
 * and red with their old and new line numbers and a plus or minus, and the code coloured by the changed file's
 * language. `path` names the file when the patch holds hunks alone.
 */
export function PatchView({ text, path }: { text: string; path?: string }) {
  return (
    <CodeBox className={styles.patch}>
      {patchFilesOf(text).map((file, index) => <PatchFileRows key={index} file={file} path={file.path ?? path} />)}
    </CodeBox>
  );
}

/** One file's rows, its code lines coloured together so a line inside a string or a comment keeps its colour. */
export function PatchFileRows({ file, path }: { file: PatchFile; path: string | undefined }) {
  const { t } = useTranslation();
  const code = file.rows.filter(row => row.kind === 'add' || row.kind === 'remove' || row.kind === 'context');
  const tokens = useHighlightedLines(code.map(row => row.text).join('\n'), path === undefined ? undefined : languageOf(path));
  const tokensOf = new Map(code.map((row, index) => [row, tokens?.[index]]));
  return file.rows.map((row, index) => {
    switch (row.kind) {
      case 'header':
      case 'hunk':
      case 'note':
        return <span key={index} className={styles.row} data-kind={row.kind}><span className={styles.whole}>{row.text}{'\n'}</span></span>;
      case 'add':
      case 'remove':
      case 'context':
        return (
          <span key={index} className={styles.row} data-kind={row.kind}>
            <span className={styles.number} aria-hidden="true">{row.oldLine}</span>
            <span className={styles.number} aria-hidden="true">{row.newLine}</span>
            {row.kind === 'context'
              ? <span className={styles.mark} />
              : <span className={styles.mark} role="img" aria-label={t(row.kind === 'add' ? 'ui.addedLine' : 'ui.removedLine')}>{row.kind === 'add' ? <PlusIcon /> : <MinusIcon />}</span>}
            <span className={styles.text}><LineText tokens={tokensOf.get(row)} text={row.text} />{'\n'}</span>
          </span>
        );
    }
  });
}

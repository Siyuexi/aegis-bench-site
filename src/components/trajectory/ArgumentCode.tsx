import type { BundledLanguage } from 'shiki/langs';
import { CodeBox, LineText } from '../../ui/code';
import { linesOf, useHighlightedLines } from '../../ui/highlight';
import styles from './ArgumentCode.module.css';

/**
 * A tool call's argument that is source: its program in the language the framework writes it in, coloured as a file's
 * text is, without line numbers, since an argument is read in place.
 */
export function ArgumentCode({ text, language }: { text: string; language: BundledLanguage }) {
  const tokens = useHighlightedLines(text, language);
  return (
    <CodeBox className={styles.argument}>
      {linesOf(text).map((line, index) => (
        <span key={index} className={styles.line}>
          <LineText tokens={tokens?.[index]} text={line} />
          {'\n'}
        </span>
      ))}
    </CodeBox>
  );
}

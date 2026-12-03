import { clsx } from 'clsx';
import type { BundledLanguage } from 'shiki/langs';
import { LineText } from '../../ui/code';
import code from '../../ui/code.module.css';
import { useHighlightedLines } from '../../ui/highlight';
import { MinusIcon, PlusIcon } from '../../ui/icons';
import type { ContentRow } from './panel';
import styles from './ContentView.module.css';

/**
 * A file's lines with their numbers: lines the agent saw marked, an edit's removed and added lines marked as such,
 * left-out lines a gap. The text is coloured by its language, from the whole file so a line reads as it does in place;
 * a removed line shows as it was, its own text looked up in the file it came from.
 */
export function ContentView({ rows, language, before, after }: {
  rows: ContentRow[];

  /** The language of the file's text, when one is known */
  language: BundledLanguage | undefined;

  /** The texts the rows were taken from, numbered as the rows are; a row's text is coloured by its own source */
  before: { text: string; first: number };
  after: { text: string; first: number };
}) {
  const [tokensBefore, tokensAfter] = [useHighlightedLines(before.text, language), useHighlightedLines(after.text, language)];
  return (
    <ol className={clsx(styles.content, code.syntax)}>
      {rows.map((row, index) => (row.kind === 'gap'
        ? <li key={`gap ${index}`} className={styles.gap} aria-hidden="true" />
        : (
          <li key={`${row.change} ${row.number} ${index}`} className={styles.row} data-change={row.change} data-seen={row.seen ? '' : undefined}>
            <span className="t-mono c-faint">{row.change === 'remove' ? '' : row.number}</span>
            <span className={clsx(styles.sign, 'c-faint')}>{{ add: <PlusIcon />, remove: <MinusIcon />, same: null }[row.change]}</span>
            <code className={styles.text}>
              <LineText tokens={(row.change === 'remove' ? tokensBefore : tokensAfter)?.[row.number - (row.change === 'remove' ? before.first : after.first)]} text={row.text} />
            </code>
          </li>
        )))}
    </ol>
  );
}

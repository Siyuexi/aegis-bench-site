import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import type { ThemedToken } from 'shiki/core';
import type { BundledLanguage } from 'shiki/langs';
import styles from './code.module.css';
import { linesOf, useHighlightedLines } from './highlight';

/** A line's text in its tokens' colours, or plain while its grammar loads. */
export function LineText({ tokens, text }: { tokens: ThemedToken[] | undefined; text: string }) {
  return tokens ? tokens.map((token, index) => <span key={index} style={{ color: token.color }}>{token.content}</span>) : text;
}

/**
 * A file's text with its lines numbered and coloured by `language`; it scrolls both ways inside its own box, so long
 * lines keep their shape, and on a narrow screen the box stops at a height.
 */
export function CodeView({ text, language, className }: { text: string; language: BundledLanguage | undefined; className?: string }) {
  const tokens = useHighlightedLines(text, language);
  return (
    <CodeBox className={className}>
      {linesOf(text).map((line, index) => (
        <span key={index} className={styles.line}>
          <span className={styles.number} aria-hidden="true">{index + 1}</span>
          <span className={styles.text}><LineText tokens={tokens?.[index]} text={line} />{'\n'}</span>
        </span>
      ))}
    </CodeBox>
  );
}

/** The box code sits in: the panel's look, the code face without ligatures, and its own scroll both ways. */
export function CodeBox({ children, className }: { children: ReactNode; className?: string }) {
  return <pre className={clsx(styles.code, className)}><code className={styles.lines}>{children}</code></pre>;
}

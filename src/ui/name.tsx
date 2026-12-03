import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import styles from './name.module.css';

/*
 * A node's id and a path as a reader finds them: a node's prefix says what it is, a path's directories say where it
 * lies, and both are set back from the name itself, so the name is what the eye lands on.
 */

/** Where a name is broken: at its last slash, and at the first colon of an id. */
function splitName(text: string): [string, string] {
  const at = text.lastIndexOf('/');
  return at < 0 ? ['', text] : [text.slice(0, at + 1), text.slice(at + 1)];
}

const Path = ({ text }: { text: string }) => {
  const [directories, name] = splitName(text);
  return <>{directories && <span className={styles.directories}>{directories}</span>}{name}</>;
};

/** A node's id, its prefix such as `file:` standing apart from the path; `children` follows the name, as a hint does. */
export function NodeId({ id, children }: { id: string; children?: ReactNode }) {
  const at = id.indexOf(':');
  return (
    <span className={clsx(styles.name, 't-mono')}>
      {at > 0 && <span className={styles.prefix}>{id.slice(0, at + 1)}</span>}
      <Path text={at > 0 ? id.slice(at + 1) : id} />
      {children}
    </span>
  );
}

/** A file's path, its directories set back from its name. */
export function PathText({ text }: { text: string }) {
  return <span className={clsx(styles.name, 't-mono')}><Path text={text} /></span>;
}

import { clsx } from 'clsx';
import { MinusIcon, PlusIcon } from '../../ui/icons';
import styles from './ChangeSize.module.css';

/** How many lines a change adds and removes. */
export function ChangeSize({ additions, deletions }: { additions: number; deletions: number }) {
  return (
    <span className={clsx(styles.size, 't-numeric')}>
      <span className="c-ok"><PlusIcon />{additions}</span>
      <span className="c-bad"><MinusIcon />{deletions}</span>
    </span>
  );
}

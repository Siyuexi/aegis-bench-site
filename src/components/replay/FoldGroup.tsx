import { useTranslation } from 'react-i18next';
import type { TouchKind } from '../../api/types';
import { MoreIcon } from '../../ui/icons';
import { FOLD_KINDS } from './fold';
import styles from './FoldGroup.module.css';
import marks from './marks.module.css';

/**
 * A fold group's face: three dots, then how many of the leaves it holds the run read, wrote and only saw, each beside
 * the cell a step's row marks the same touch with. It is a pill, not a box, so it never reads as a node of the world.
 */
export function FoldGroupMark({ counts }: { counts: Record<TouchKind, number> }) {
  const { t } = useTranslation();
  return (
    <span className={styles.group}>
      <MoreIcon />
      {FOLD_KINDS.filter(kind => counts[kind] > 0).map(kind => (
        <span key={kind} className={styles.count} aria-label={t(`console.replay.legend.node.${kind}`)}>
          <span className={marks.cell} data-kind={kind} />
          <span className="t-mono">{counts[kind]}</span>
        </span>
      ))}
    </span>
  );
}

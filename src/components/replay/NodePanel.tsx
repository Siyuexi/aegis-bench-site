import { useTranslation } from 'react-i18next';
import type { ReplayPanelBlock } from '../../api/types';
import { PANEL_SCOPES, type PanelScope } from '../../routes/consoleReplay';
import { IconButton, SegmentedControl, TextLink } from '../../ui/controls';
import { NodeId } from '../../ui/name';
import { CloseIcon, MaximizeIcon } from '../../ui/icons';
import { PANEL_BLOCKS } from './blocks';
import type { PanelBlockProps } from './panel';
import { PanelSection } from './PanelBlocks';
import styles from './NodePanel.module.css';

/**
 * A node in full, in the side panel. When the agent saw some of the node's data, the panel shows either what it saw at
 * the step that last showed it, the call's output first as the trajectory records it, or the node's data whole; the
 * benchmark's blocks follow in its order. The panel widens to the whole canvas for a node with much to read. A node
 * whose data a task file holds links to it at `fileAddress`.
 */
export function NodePanel({ layerName, blocks, maximized, fileAddress, onScope, onMaximize, onClose, ...props }: PanelBlockProps & {
  layerName: string;
  blocks: ReplayPanelBlock[];
  maximized: boolean;
  fileAddress: string | undefined;
  onScope: (scope: PanelScope) => void;
  onMaximize: (maximized: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { node, scope, seen } = props;
  return (
    <aside className={styles.panel} aria-label={t('console.replay.panel.label', { node: node.label })}>
      <header className={styles.head}>
        <div className={styles.title}>
          <NodeId id={node.id} />
          <span className="t-micro c-faint">{layerName}</span>
          {fileAddress && <TextLink className="t-micro" to={fileAddress}>{t('console.replay.panel.openFile')}</TextLink>}
        </div>
        <span className={styles.actions}>
          <IconButton label={t(maximized ? 'console.replay.panel.restore' : 'console.replay.panel.maximize')} onClick={() => onMaximize(!maximized)} variant="quiet">
            <MaximizeIcon direction={maximized ? 'in' : 'out'} />
          </IconButton>
          <IconButton label={t('console.replay.panel.close')} onClick={onClose} variant="quiet"><CloseIcon /></IconButton>
        </span>
      </header>
      <div className={styles.body}>
        {seen && (
          <SegmentedControl
            label={t('console.replay.panel.scope')} value={scope} onChange={onScope}
            choices={PANEL_SCOPES.map(value => ({ value, label: value === 'seen' ? t('console.replay.panel.seen', { step: seen.touch.step }) : t('console.replay.panel.whole') }))}
          />
        )}
        {seen && scope === 'seen' && (
          <PanelSection title={t('console.replay.panel.output', { step: seen.touch.step, verb: seen.touch.verb })}>
            <pre className={styles.output}>{seen.output}</pre>
          </PanelSection>
        )}
        {blocks.map(block => {
          const Block = PANEL_BLOCKS[block];
          return <Block key={block} {...props} />;
        })}
      </div>
    </aside>
  );
}

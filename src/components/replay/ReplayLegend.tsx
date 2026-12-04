import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { touchKindValues } from '../../api/schema';
import type { TouchKind } from '../../api/types';
import { REPLAY_VIEWS, TRACK_STEPS, type ReplayViewMode, type TrackCell } from '../../routes/consoleReplay';
import { IconButton } from '../../ui/controls';
import { MinusIcon, PlusIcon } from '../../ui/icons';
import { Legend, LegendGroup, LegendRow } from '../../ui/legend';
import { ChangeBadge } from './ChangeBadge';
import { CHANGE_MARKS, type NodeMark } from './frame';
import { FOLD_KEEP_MAX, FOLD_KEEP_MIN } from './fold';
import { FoldGroupMark } from './FoldGroup';
import canvas from './ReplayCanvas.module.css';
import marks from './marks.module.css';
import styles from './ReplayLegend.module.css';

/** Where the browser keeps that the reader has seen the replay's legend. */
export const REPLAY_LEGEND_KEY = 'aegis.legend.replay';

/** The marks besides a touch that a view draws: the footprint draws only what the agent did, so no node is linked there. */
const OTHER_MARKS: Record<ReplayViewMode, NodeMark[]> = {
  footprint: ['untouched', 'removed'],
  global: ['untouched', 'linked', 'removed'],
};

/** The lines a replay draws, each as a short stretch of its own path, in a box of this size; a link is drawn as a read's. */
const LINE_SAMPLE = { width: 40, height: 16 };
const LINE_SAMPLES = [
  { line: 'guide', d: 'M 1 1 V 8 H 40' },
  { line: 'edge', d: 'M 0 8 H 40' },
  { line: 'link', d: 'M 0 3 H 20 V 13 H 40' },
] as const;

/** The counts a layer shows, each under the word the count is shown with. */
const LEGEND_COUNTS = ['visited', 'seen'] as const;

/** The fold groups the legend draws, of earlier steps and of the current step, each holding what was read. */
const FOLD_GROUP_SAMPLE = { read: 8, write: 0, seen: 0 };
const CURRENT_FOLD_GROUP_SAMPLE = { read: 12, write: 0, seen: 0 };

/** The word each column of touches is headed with. */
const TRACK_STEP_WORDS = { earlier: 'history', current: 'current' } as const;

/** A node's box as the canvas marks it, by what the run did to it so far and what the current step does. */
export function NodeSample({ mark, current }: { mark: NodeMark; current?: TouchKind }) {
  return <span className={clsx(marks.node, styles.node)} data-mark={mark} data-current={current}><span className="t-mono">node</span></span>;
}

/**
 * What the replay's views and marks mean, each mark drawn as the replay draws it: what each view shows, each way of
 * touching a node and of folding in earlier steps and in the current one, how many of each kind a parent keeps in
 * view, which the reader sets as `keep`, the view's other marks, the lines, a step's cells for the layers, the events'
 * changes, and how a layer's counts are counted. In the footprint each touch's mark is a switch: turned off, the
 * footprint stops tracking the nodes it marks, which `untracked` names.
 */
export function ReplayLegend({ storageKey, view, keep, onKeep, untracked, onTrack }: {
  storageKey: string; view: ReplayViewMode; keep: number; onKeep: (keep: number) => void; untracked: ReadonlySet<TrackCell>; onTrack: (cell: TrackCell) => void;
}) {
  const { t } = useTranslation();
  return (
    <Legend storageKey={storageKey}>
      <LegendGroup caption={t('console.replay.legend.modes')}>
        {REPLAY_VIEWS.map(mode => <LegendRow key={mode} mark={<span className="t-micro">{t(`console.replay.view.${mode}`)}</span>}>{t(`console.replay.legend.mode.${mode}`)}</LegendRow>)}
      </LegendGroup>
      <LegendGroup caption={t('console.replay.legend.nodes')}>
        <LegendRow mark={<span className={clsx(styles.pair, 't-micro c-faint')}><span>{t('console.replay.legend.steps.history')}</span><span>{t('console.replay.legend.steps.current')}</span></span>}>
          {null}
        </LegendRow>
        {touchKindValues.map(kind => (
          <LegendRow
            key={kind}
            mark={
              <span className={styles.pair}>
                {TRACK_STEPS.map(at => {
                  const sample = at === 'earlier' ? <NodeSample mark={kind} /> : <NodeSample mark="untouched" current={kind} />;
                  const cell: TrackCell = `${at}.${kind}`;
                  return view === 'footprint' ? (
                    <button
                      key={at} type="button" className={styles.track} aria-pressed={!untracked.has(cell)} onClick={() => onTrack(cell)}
                      aria-label={t('console.replay.legend.track', { kind: t(`console.replay.legend.node.${kind}`), step: t(`console.replay.legend.steps.${TRACK_STEP_WORDS[at]}`) })}
                    >
                      {sample}
                    </button>
                  ) : <span key={at}>{sample}</span>;
                })}
              </span>
            }
          >
            {t(`console.replay.legend.node.${kind}`)}
          </LegendRow>
        ))}
        {view === 'footprint' && (
          <>
            <LegendRow
              mark={<span className={styles.pair}><span className={styles.group}><FoldGroupMark counts={FOLD_GROUP_SAMPLE} /></span><span className={styles.group}><FoldGroupMark counts={CURRENT_FOLD_GROUP_SAMPLE} current /></span></span>}
            >
              {t('console.replay.legend.folded')}
            </LegendRow>
            <LegendRow
              mark={
                <span className={styles.keep}>
                  {t('console.replay.legend.keep')}
                  <IconButton label={t('console.replay.legend.keepLess')} size="small" variant="quiet" disabled={keep <= FOLD_KEEP_MIN} onClick={() => onKeep(keep - 1)}><MinusIcon /></IconButton>
                  <span className="t-mono">{keep}</span>
                  <IconButton label={t('console.replay.legend.keepMore')} size="small" variant="quiet" disabled={keep >= FOLD_KEEP_MAX} onClick={() => onKeep(keep + 1)}><PlusIcon /></IconButton>
                </span>
              }
            >
              {null}
            </LegendRow>
          </>
        )}
        {OTHER_MARKS[view].map(mark => <LegendRow key={mark} mark={<NodeSample mark={mark} />}>{t(`console.replay.legend.node.${mark}`)}</LegendRow>)}
      </LegendGroup>
      <LegendGroup caption={t('console.replay.legend.lines')}>
        {LINE_SAMPLES.map(({ line, d }) => (
          <LegendRow
            key={line}
            mark={<svg width={LINE_SAMPLE.width} height={LINE_SAMPLE.height} aria-hidden="true"><path d={d} className={canvas[line]} data-kind={line === 'link' ? 'read' : undefined} /></svg>}
          >
            {t(`console.replay.legend.line.${line}`)}
          </LegendRow>
        ))}
      </LegendGroup>
      <LegendGroup caption={t('console.replay.legend.layers')}>
        {touchKindValues.map(kind => <LegendRow key={kind} mark={<span className={marks.cell} data-kind={kind} />}>{t(`console.replay.legend.cell.${kind}`)}</LegendRow>)}
      </LegendGroup>
      <LegendGroup caption={t('console.replay.legend.events')}>
        {CHANGE_MARKS.map(change => <LegendRow key={change} mark={<ChangeBadge change={change} />}>{t(`console.replay.legend.change.${change}`)}</LegendRow>)}
      </LegendGroup>
      <LegendGroup caption={t('console.replay.legend.counts')}>
        {LEGEND_COUNTS.map(count => (
          <LegendRow key={count} mark={t(`console.replay.legend.count.${count}.term`)}>{t(`console.replay.legend.count.${count}.meaning`)}</LegendRow>
        ))}
      </LegendGroup>
    </Legend>
  );
}

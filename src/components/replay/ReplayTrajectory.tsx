import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Touch, TouchKind, TrajectoryStep, WorldEvent, WorldLayer } from '../../api/types';
import { ArrowIcon, IconButton } from '../../ui/controls';
import { MaximizeIcon } from '../../ui/icons';
import { InfoHint } from '../../ui/hint';
import { REDUCED_MOTION_QUERY, useMediaQuery } from '../../ui/media';
import { NodeId } from '../../ui/name';
import { AtifFields, AtifStepSummary } from '../trajectory/AtifStep';
import { ChangeBadge } from './ChangeBadge';
import { ChangeDetail } from './ChangeDetail';
import { changeMarkOf, nodeOfChange } from './frame';
import marks from './marks.module.css';
import styles from './ReplayTrajectory.module.css';

/**
 * The trajectory beside the world: every step a row as ATIF records it, with a cell per layer for what the step did
 * to it. The current step opens in place to what it did in the record's own words: its calls' arguments, the nodes it
 * touched and the events it caused, each node a way to open it in the panel. The steps still to come are faded.
 * Folded, it is a strip that keeps the current step in sight and opens it again, leaving its room to the world;
 * maximized, it takes the world's room too, for a step with much to read.
 */
export function ReplayTrajectory({ steps, agent, layers, layerTouches, touches, events, current, collapsed, maximized, onCollapse, onMaximize, onStep, onSelect }: {
  steps: TrajectoryStep[];

  /** The name of the agent system the trajectory records, whose tools' arguments are shown as it writes them */
  agent: string;
  layers: WorldLayer[];
  layerTouches: Map<number, Map<string, TouchKind>>;

  /** The current step's touches and events */
  touches: Touch[];
  events: WorldEvent[];

  current: number;
  collapsed: boolean;
  maximized: boolean;
  onCollapse: (collapsed: boolean) => void;
  onMaximize: (maximized: boolean) => void;
  onStep: (step: number) => void;
  onSelect: (node: string) => void;
}) {
  const { t } = useTranslation();
  const currentRow = useRef<HTMLLIElement>(null);
  const reduceMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  // A block, not an expression: browsers that return a promise from scrollIntoView would hand React a cleanup that is not a function.
  useEffect(() => {
    currentRow.current?.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [current, reduceMotion]);
  const node = (id: string) => <button type="button" className={styles.node} onClick={() => onSelect(id)}><NodeId id={id} /></button>;
  const field = (name: string, lines: ReactNode[]) => lines.length > 0 && (
    <div className={styles.field}>
      <span className="t-mono c-faint">{name}</span>
      <div className={styles.lines}>{lines}</div>
    </div>
  );
  if (collapsed) {
    return (
      <section className={styles.strip} aria-label={t('console.replay.trajectory')}>
        <IconButton label={t('console.replay.expandTrajectory')} size="small" variant="quiet" onClick={() => onCollapse(false)}><ArrowIcon direction="right" /></IconButton>
        <span className="t-micro c-muted">{`${t('console.replay.trajectory')} · ${t('console.replay.playback.position', { step: current, last: steps.at(-1)?.step_id ?? current })}`}</span>
      </section>
    );
  }
  return (
    <section className={styles.trajectory} aria-label={t('console.replay.trajectory')}>
      <header className={styles.head}>
        <span className={styles.title}>
          <span className="t-label">{t('console.replay.trajectory')}</span>
          <span className="t-micro c-faint">{t('console.replay.steps', { count: steps.length })}</span>
        </span>
        <span className={styles.tools}>
          <span className="t-micro c-faint">{t('console.replay.layerCells.label')}</span>
          <InfoHint label={t('console.replay.layerCells.label')}>{t('console.replay.layerCells.hint', { layers: layers.map(layer => layer.name).join(t('console.replay.layerCells.separator')) })}</InfoHint>
          <IconButton label={t(maximized ? 'console.replay.restoreTrajectory' : 'console.replay.maximizeTrajectory')} size="small" variant="quiet" onClick={() => onMaximize(!maximized)}>
            <MaximizeIcon direction={maximized ? 'in' : 'out'} />
          </IconButton>
          <IconButton label={t('console.replay.collapseTrajectory')} size="small" variant="quiet" onClick={() => onCollapse(true)}><ArrowIcon direction="left" /></IconButton>
        </span>
      </header>
      <ol className={styles.rows}>
        {steps.map(step => (
          <li key={step.step_id} ref={step.step_id === current ? currentRow : undefined} className={styles.step} data-later={step.step_id > current ? '' : undefined}>
            <button type="button" className={styles.row} aria-current={step.step_id === current ? 'step' : undefined} onClick={() => onStep(step.step_id)}>
              <AtifStepSummary step={step} />
              <span className={styles.cells} aria-hidden="true">
                {layers.map(layer => <span key={layer.id} className={styles.slot}><span className={marks.cell} data-kind={layerTouches.get(step.step_id)?.get(layer.id)} /></span>)}
              </span>
            </button>
            {step.step_id === current && (touches.length > 0 || events.length > 0 || (step.tool_calls ?? []).length > 0) && (
              <div className={styles.detail}>
                {(step.tool_calls ?? []).map(call => (
                  <div key={call.tool_call_id} className={styles.arguments}>
                    <span className="t-mono c-faint">arguments</span>
                    <AtifFields record={call.arguments} agent={agent} call={call} />
                  </div>
                ))}
                {field('touches', touches.map((touch, index) => (
                  <span key={`${touch.node} ${index}`} className={styles.line}><span className={styles.verb}><span className={marks.cell} data-kind={touch.kind} /><span className="t-mono c-muted">{touch.verb}</span></span>{node(touch.node)}</span>
                )))}
                {field('events', events.map((event, index) => {
                  const id = nodeOfChange(event.change);
                  return (
                    <span key={index} className={styles.line}>
                      <span className={styles.verb}><ChangeBadge change={changeMarkOf(event.change)} /><span className="t-mono c-muted">{event.change.type}</span></span>
                      {id === undefined ? <span className="t-mono"><ChangeDetail change={event.change} /></span> : node(id)}
                    </span>
                  );
                }))}
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

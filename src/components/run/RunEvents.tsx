import { clsx } from 'clsx';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import type { RunEvent, RunEventRow } from '../../api/types';
import { Loading } from '../../ui/content';
import { TextLink } from '../../ui/controls';
import { useDetailLayout } from '../../ui/detailLayout';
import { DetailSplit, DropdownDetail } from '../../ui/split';
import { AtifFields } from '../trajectory/AtifStep';
import { HuggingFaceBoundary } from './HuggingFace';
import styles from './RunEvents.module.css';

/** Where the list reads one whole event from. */
export interface RunEventSource {
  useEvent: (index: number) => RunEvent;
}

/**
 * A run's events as the API lists them: each row shows its index, kind, tool and excerpt, and opens to the whole event
 * beside the list, which the source reads by its index; every field shows under its own name, and nothing is
 * translated, renamed or regrouped.
 */
export function RunEventList({ events, source, opened, onOpen, onStep }: {
  events: RunEventRow[]; source: RunEventSource; opened: number | undefined; onOpen: (index: number | undefined) => void; onStep: (step: number) => void;
}) {
  const dropdown = useDetailLayout() === 'dropdown';
  const chosen = events.find(event => event.index === opened);
  return (
    <DetailSplit
      title={chosen && <span className="t-mono">{chosen.index} {chosen.kind}</span>} onClose={() => onOpen(undefined)}
      detail={chosen && <RunEventRecord source={source} event={chosen} onStep={onStep} />}
      list={(
        <ol className={styles.events}>
          {events.map(event => {
            const open = event.index === opened;
            return (
              <li key={event.index} className={clsx(styles.event, event.kind === 'error' && styles.failed)}>
                <button type="button" className={styles.head} onClick={() => onOpen(open ? undefined : event.index)} aria-expanded={open}>
                  <span className={clsx(styles.index, 't-mono c-faint')}>{event.index}</span>
                  <span className="t-mono c-muted">{event.kind}</span>
                  {event.tool && <span className="t-mono">{event.tool}</span>}
                  <span className={clsx(styles.excerpt, 't-small')}>{event.excerpt}</span>
                </button>
                {open && dropdown && <DropdownDetail><RunEventRecord source={source} event={event} onStep={onStep} /></DropdownDetail>}
              </li>
            );
          })}
        </ol>
      )}
    />
  );
}

/** One event whole, with the way to the step of the trajectory it belongs to. */
export function RunEventRecord({ source, event, onStep }: { source: RunEventSource; event: RunEventRow; onStep: (step: number) => void }) {
  const { t } = useTranslation();
  return (
    <div className={styles.record}>
      <HuggingFaceBoundary resetKey={String(event.index)}>
        <Suspense fallback={<Loading />}>
          <RunEventFields source={source} index={event.index} />
        </Suspense>
      </HuggingFaceBoundary>
      <TextLink className="t-micro" onClick={() => onStep(event.stepId)}>{t('console.run.events.inTrajectory')}</TextLink>
    </div>
  );
}

/** One event as the API returns it, its record nested as the trajectory records it. */
export function RunEventFields({ source, index }: { source: RunEventSource; index: number }) {
  return <AtifFields record={source.useEvent(index)} />;
}

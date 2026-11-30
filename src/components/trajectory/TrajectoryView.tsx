import { clsx } from 'clsx';
import { Suspense, useDeferredValue, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { trajectoryDisplayValues } from '../../api/schema';
import type { RunTrace, TimelineLegend, TimelineStep, TrajectoryDisplay, TrajectoryPage } from '../../api/types';
import { TRAJECTORY_PAGE_SIZE, trajectoryPageStartOf } from '../../routes/runRecords';
import { Loading } from '../../ui/content';
import { ArrowIcon, IconButton, SegmentedControl } from '../../ui/controls';
import { useDetailLayout } from '../../ui/detailLayout';
import { InfoHint } from '../../ui/hint';
import { Pager } from '../../ui/navigation';
import { DetailSplit, DropdownDetail } from '../../ui/split';
import { OutcomeLegend } from '../run/OutcomeLegend';
import { CurrentStepLegendRow, RunScrubber, TimelineLegendGroup } from '../run/RunTimeline';
import { AtifFields, AtifStepSummary } from './AtifStep';
import { StepRecord } from './StepRecord';
import { TraceView } from './TraceView';
import styles from './TrajectoryView.module.css';

/** Where the view reads the run's trajectory from, a page at a time, and its trace: the public site's API or the console's. */
export interface TrajectorySource {
  usePage: (offset: number, pageSize: number) => TrajectoryPage;
  useTrace: () => RunTrace;
}

/**
 * The ATIF trajectory shown as a list of its steps a page at a time, or as its trace on one clock. The list has the
 * run's timeline of marks above it; selecting a step in either opens that step, every field as the trajectory records
 * it, turning the list to its page.
 */
export function TrajectoryView({ source, display, onDisplay, ...steps }: StepListProps & {
  source: TrajectorySource;
  display: TrajectoryDisplay;
  onDisplay: (display: TrajectoryDisplay) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className={styles.view}>
      <SegmentedControl
        label={t('runs.display.label')} choices={trajectoryDisplayValues.map(value => ({ value, label: t(`runs.display.${value}`) }))}
        value={display} onChange={onDisplay}
      />
      {display === 'trace'
        ? <TraceView source={source} selected={steps.selected} onSelect={steps.onSelect} />
        : <StepList source={source} {...steps} />}
    </div>
  );
}

interface StepListProps {
  /** The run's agent steps as the server marked them */
  timeline: TimelineStep[];

  legend: TimelineLegend;

  /** Where the browser keeps that the reader has seen the legend of the timeline's marks */
  legendKey: string;

  /** Step ids the failure review relies on; they are marked in the list */
  evidence: number[];

  selected: number | undefined;
  onSelect: (stepId: number | undefined) => void;
}

/** The run's timeline of marks and a list of its steps a page at a time. */
export function StepList({ source, timeline, legend, legendKey, evidence, selected, onSelect }: StepListProps & { source: TrajectorySource }) {
  const { t } = useTranslation();
  // The list turns to the page holding a newly selected step; turning pages keeps the step open beside the list.
  const [pageStart, setPageStart] = useState(selected === undefined ? 0 : trajectoryPageStartOf(selected));
  const [followed, setFollowed] = useState(selected);
  if (selected !== followed) {
    setFollowed(selected);
    if (selected !== undefined) {
      setPageStart(trajectoryPageStartOf(selected));
    }
  }
  // The page in view stays until the next one arrives.
  const page = source.usePage(useDeferredValue(pageStart), TRAJECTORY_PAGE_SIZE);
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const { items: _items, total: _total, ...trajectoryFields } = page;
  const firstShown = page.items[0]?.step_id;
  const lastShown = page.items.at(-1)?.step_id;
  const selectedRow = useRef<HTMLLIElement>(null);
  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected, firstShown]);
  const stepIds = timeline.map(step => step.stepId);
  const position = stepIds.indexOf(selected ?? -1);
  const go = (offset: number) => onSelect(stepIds[Math.min(stepIds.length - 1, Math.max(0, (position < 0 ? 0 : position) + offset))]);
  const dropdown = useDetailLayout() === 'dropdown';
  const list = (
    <>
      <ol className={styles.steps}>
        {page.items.map(step => {
          const open = step.step_id === selected;
          return (
            <li key={step.step_id} ref={open ? selectedRow : undefined} className={clsx(styles.step, evidence.includes(step.step_id) && styles.evidence)}>
              <button type="button" className={styles.stepHead} onClick={() => onSelect(open ? undefined : step.step_id)} aria-pressed={open}>
                <AtifStepSummary step={step} mark={timeline.find(entry => entry.stepId === step.step_id)?.mark} />
              </button>
              {open && dropdown && <DropdownDetail><Suspense fallback={<Loading />}><StepRecord source={source} stepId={step.step_id} /></Suspense></DropdownDetail>}
            </li>
          );
        })}
      </ol>
      {page.total > TRAJECTORY_PAGE_SIZE && (
        <Pager
          label={t('runs.stepRange', { from: firstShown, to: lastShown, total: page.total })}
          atStart={pageStart === 0} atEnd={pageStart + TRAJECTORY_PAGE_SIZE >= page.total}
          onPrevious={() => setPageStart(pageStart - TRAJECTORY_PAGE_SIZE)} onNext={() => setPageStart(pageStart + TRAJECTORY_PAGE_SIZE)}
        />
      )}
    </>
  );
  return (
    <div className={styles.view}>
      {timeline.length > 0 && (
        <div className={styles.controls}>
          <IconButton label={t('runs.previousStep')} onClick={() => go(-1)}><ArrowIcon direction="left" /></IconButton>
          <IconButton label={t('runs.nextStep')} onClick={() => go(1)}><ArrowIcon direction="right" /></IconButton>
          <RunScrubber timeline={timeline} current={selected} onSelect={onSelect} />
          <span className={clsx(styles.position, 't-micro c-muted')}>{selected === undefined ? t('runs.stepCount', { count: page.total }) : t('runs.stepOf', { step: selected, count: page.total })}</span>
          <OutcomeLegend storageKey={legendKey}>
            <TimelineLegendGroup legend={legend}><CurrentStepLegendRow /></TimelineLegendGroup>
          </OutcomeLegend>
        </div>
      )}
      <DetailSplit
        list={list} title={selected === undefined ? undefined : t('runs.stepOf', { step: selected, count: page.total })} onClose={() => onSelect(undefined)}
        detail={selected === undefined ? undefined : <Suspense fallback={<Loading />}><StepRecord source={source} stepId={selected} /></Suspense>}
      />
      <div className={styles.facts}>
        <button type="button" className={clsx(styles.factsHead, 't-mono c-faint')} aria-expanded={fieldsOpen} onClick={() => setFieldsOpen(!fieldsOpen)}>{page.schema_version}</button>
        <InfoHint label={t('ui.about', { subject: t('runs.tab.trajectory') })}>{t('runs.trajectoryNote')}</InfoHint>
      </div>
      {fieldsOpen && <AtifFields record={trajectoryFields} />}
    </div>
  );
}


import * as Popover from '@radix-ui/react-popover';
import { clsx } from 'clsx';
import { Suspense, useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MAX_COMPARED_RUNS, combinationKey } from '../../api/constraints';
import type { CombinationRuns, ComparedRun, TaskComparison } from '../../api/types';
import { LIST_SEPARATOR, MAX_PANEL_TRAJECTORIES, type ComparisonIntents, type ComparisonView } from '../../routes/comparison';
import { CodeView } from '../../ui/code';
import { Loading } from '../../ui/content';
import { IconButton, SmallPill, TextLink } from '../../ui/controls';
import { Hint, InfoHint } from '../../ui/hint';
import hint from '../../ui/hint.module.css';
import { CloseIcon, FileIcon, LinkArrowIcon } from '../../ui/icons';
import { CombinationLabel, VendorBadge } from '../model/ModelBadge';
import { FailureClassTag } from '../result/FailureClassTag';
import { combinationName, formatCost } from '../result/presentation';
import { HuggingFaceBoundary } from '../run/HuggingFace';
import { OutcomeBadge, OutcomeDot } from '../run/Outcome';
import { PanelTrajectories } from '../trajectory/AnnotatedTrajectory';
import { COMPARISON_BLOCKS } from './blocks';
import { numeralAt, type ComparisonSource } from './comparison';
import { ComparisonLegend } from './ComparisonLegend';
import { BlockHead, Cell, ComparisonTable, RunNumeral } from './ComparisonTable';
import styles from './TaskComparison.module.css';

/*
 * A task's runs side by side, as the console's task page and the public run records both show them: the task's runs to
 * choose from, a column per run whose rows open in place, and a side panel for whole trajectories. Each site lends the
 * comparison how it reads what it shows and where a run's own page is.
 */

/** What every run received, its first lines until asked for the whole. */
export function TaskInput({ instruction, reportSchema }: { instruction: string; reportSchema?: string }) {
  const { t } = useTranslation();
  const [whole, setWhole] = useState(false);
  return (
    <section className={styles.input}>
      <header className={styles.head}>
        <h2 className="t-label">{t('compare.input')}</h2>
        <InfoHint label={t('ui.about', { subject: t('compare.input') })}>{t('compare.inputHint')}</InfoHint>
        <TextLink className={clsx(styles.whole, 't-micro')} expanded={whole} onClick={() => setWhole(!whole)}>
          {whole ? t('compare.collapseInput') : t('compare.expandInput')}
        </TextLink>
      </header>
      <p className={clsx(styles.instruction, !whole && styles.clamped)}>{instruction}</p>
      {whole && reportSchema && <CodeView className={styles.schema} text={reportSchema} language="json" />}
    </section>
  );
}

/**
 * The comparison of a task's runs as a page shows it: a way in to the choice until a run is chosen, then the chosen
 * runs side by side, or, when their records on Hugging Face cannot be read, a note saying so in their place.
 * `legendKey` is where the browser keeps that the reader has seen the comparison's legend.
 */
export function RunComparison({ entrants, source, view, intents, legendKey }: {
  entrants: CombinationRuns[]; source: ComparisonSource; view: ComparisonView; intents: ComparisonIntents; legendKey: string;
}) {
  return view.compared.length > 0 ? (
    <HuggingFaceBoundary resetKey={view.compared.join(LIST_SEPARATOR)}>
      <Suspense fallback={<Loading />}>
        <ComparedRuns entrants={entrants} source={source} view={view} intents={intents} legendKey={legendKey} />
      </Suspense>
    </HuggingFaceBoundary>
  ) : <RunChoice entrants={entrants} view={view} onCompare={intents.onCompare} />;
}

/** Before any run is chosen, the comparison is a way in to the choice, which opens over the page instead of filling it. */
export function RunChoice({ entrants, view, onCompare }: { entrants: CombinationRuns[]; view: ComparisonView; onCompare: (runId: string) => void }) {
  const { t } = useTranslation();
  return (
    <section className={styles.choice}>
      <header className={styles.head}>
        <h2 className="t-label">{t('compare.pickTitle')}</h2>
        <InfoHint label={t('ui.about', { subject: t('compare.pickTitle') })}>{t('compare.pickHint', { max: MAX_COMPARED_RUNS, open: MAX_PANEL_TRAJECTORIES })}</InfoHint>
      </header>
      <RunChooser entrants={entrants} view={view} onCompare={onCompare} />
    </section>
  );
}

/** A pill that counts the runs chosen and opens every run of the task to choose from. */
export function RunChooser({ entrants, view, onCompare }: { entrants: CombinationRuns[]; view: ComparisonView; onCompare: (runId: string) => void }) {
  const { t } = useTranslation();
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <SmallPill className={styles.choose}>{t('compare.pick')}<span className="t-numeric c-muted">{view.compared.length} / {MAX_COMPARED_RUNS}</span></SmallPill>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={clsx(hint.popover, styles.chooser)} align="start" sideOffset={8} collisionPadding={12}>
          <RunPicker entrants={entrants} view={view} onCompare={onCompare} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Every combination's runs of the task as chips that add a run to the comparison or take it out. */
export function RunPicker({ entrants, view, onCompare }: { entrants: CombinationRuns[]; view: ComparisonView; onCompare: (runId: string) => void }) {
  const { t } = useTranslation();
  const list = useRef<HTMLUListElement>(null);
  const [widths, setWidths] = useState<{ name: number; runs: number }>();
  useLayoutEffect(() => {
    const listElement = list.current;
    if (!listElement) {
      throw new Error('The run picker renders its list before its layout effect runs');
    }
    // A range spans a part's contents at their own width, whatever width the part itself is given.
    const widest = (selector: string) => Math.ceil(Math.max(...[...listElement.querySelectorAll(selector)].map(part => {
      const range = document.createRange();
      range.selectNodeContents(part);
      return range.getBoundingClientRect().width;
    })));
    const measure = () => setWidths({ name: widest(`.${styles.entrantName}`), runs: widest(`.${styles.chips}`) });
    measure();
    // Names change width when the fonts arrive.
    void document.fonts.ready.then(measure);
  }, [entrants]);
  return (
    <ul ref={list} className={styles.entrants} style={widths && { '--name-width': `${widths.name}px`, '--runs-width': `${widths.runs}px` } as CSSProperties}>
      {entrants.map(({ model, harness, runs }) => (
        <li key={combinationKey(model.id, harness.id)} className={styles.entrant}>
          <span className={styles.entrantName}><CombinationLabel model={model} harness={harness} /></span>
          <span className={styles.chips}>
            {runs.map(run => {
              const chosen = view.compared.includes(run.id);
              return (
                <SmallPill
                  key={run.id} pressed={chosen} disabled={!chosen && view.compared.length >= MAX_COMPARED_RUNS} onClick={() => onCompare(run.id)}
                  aria-label={t('compare.runOf', { attempt: run.attempt, outcome: t(`runs.outcome.${run.outcome}`) })}
                >
                  <OutcomeDot outcome={run.outcome} />{run.attempt}
                </SmallPill>
              );
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The comparison: a column per run, a row per part of each block, each item opening in place; a run's trajectory opens
 * in the side panel. The legend of its marks stands beside the choice of runs.
 */
export function ComparedRuns({ entrants, source, view, intents, legendKey }: {
  entrants: CombinationRuns[]; source: ComparisonSource; view: ComparisonView; intents: ComparisonIntents; legendKey: string;
}) {
  const { t } = useTranslation();
  // The runs shown stay until the newly chosen ones load, while the choices show at once.
  const comparison = source.useComparison(useDeferredValue(view.compared.join(LIST_SEPARATOR)).split(LIST_SEPARATOR));
  const shown = comparison.runs.filter(run => view.panel.includes(run.id));
  const tools = (
    <span className={styles.tools}>
      <RunChooser entrants={entrants} view={view} onCompare={intents.onCompare} />
      <ComparisonLegend storageKey={legendKey} model={comparison.runs[0].model} categories={comparison.categories} />
    </span>
  );
  return (
    <>
      <ComparisonTable columns={comparison.runs.length} label={t('compare.label')}>
        <BlockHead title={t('compare.runs')} hint={t('compare.pickHint', { max: MAX_COMPARED_RUNS, open: MAX_PANEL_TRAJECTORIES })} aside={tools}>
          {comparison.runs.map((run, index) => (
            <Cell key={run.id}>
              <RunHead run={run} numeral={numeralAt(index)}>
                <RunActions run={run} runPath={source.runPath} onRemove={() => intents.onCompare(run.id)} />
              </RunHead>
            </Cell>
          ))}
        </BlockHead>
        {comparison.blocks.map(block => {
          const Block = COMPARISON_BLOCKS[block];
          return (
            <Block
              key={block} comparison={comparison} expanded={view.expand} allChecks={view.allChecks}
              onExpand={intents.onExpand} onTrajectory={intents.onTrajectory} onAllChecks={intents.onAllChecks}
            />
          );
        })}
      </ComparisonTable>
      {shown.length > 0 && <TrajectoryPanel comparison={comparison} shown={shown} source={source} view={view} intents={intents} />}
    </>
  );
}

/**
 * The side panel the trajectory block opens: one run's trajectory, or two side by side, over the window's right edge
 * while the comparison stays in reach. Its numerals choose the runs; Escape or its close button closes it.
 */
export function TrajectoryPanel({ comparison, shown, source, view, intents }: {
  comparison: TaskComparison; shown: ComparedRun[]; source: ComparisonSource; view: ComparisonView; intents: ComparisonIntents;
}) {
  const { t } = useTranslation();
  const close = intents.onClosePanel;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
  return (
    <aside className={clsx(styles.panel, shown.length > 1 && styles.pair)} aria-label={t('compare.panel.label')}>
      <header className={styles.panelHead}>
        <h2 className="t-label">{t('compare.blocks.trajectory.title')}</h2>
        <span className={styles.panelRuns} role="group" aria-label={t('compare.panel.runs', { max: MAX_PANEL_TRAJECTORIES })}>
          {comparison.runs.map((run, index) => (
            <Hint key={run.id} content={`${combinationName(run.model, run.harness)} · ${t('compare.attempt', { attempt: run.attempt })}`}>
              <SmallPill pressed={view.panel.includes(run.id)} onClick={() => intents.onPanelRun(run.id)}>{numeralAt(index)}</SmallPill>
            </Hint>
          ))}
        </span>
        <IconButton label={t('compare.panel.close')} variant="quiet" size="small" onClick={close}><CloseIcon /></IconButton>
      </header>
      <div className={styles.panelScroll}>
        <HuggingFaceBoundary resetKey={view.panel.join(LIST_SEPARATOR)}>
          <Suspense fallback={<Loading />}>
            <PanelTrajectories comparison={comparison} shown={shown} labels={view.labels} onLabel={intents.onLabel} source={source} />
          </Suspense>
        </HuggingFaceBoundary>
      </div>
    </aside>
  );
}

/** Who ran a run and what came of it, under the numeral the comparison gives it. */
export function RunHead({ run, numeral, children }: { run: ComparedRun; numeral: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className={styles.runHead}>
      <p className={styles.runName}>
        <RunNumeral numeral={numeral} />
        <VendorBadge model={run.model} />
        <span className="t-label">{run.model.name}</span>
        <span className="t-small c-muted">{run.harness.name} · {t('compare.attempt', { attempt: run.attempt })}</span>
      </p>
      <p className={styles.runFacts}>
        <OutcomeBadge outcome={run.outcome} />
        {/* A failure shows its review's class, or that it is unreviewed; the public site has the review without the class. */}
        {run.outcome === 'failed' && (run.failureClass || !run.review) && <FailureClassTag failureClass={run.failureClass} />}
        {(run.metrics.durationMinutes !== undefined || run.metrics.cost) && (
          <span className="t-micro c-muted">
            {[run.metrics.durationMinutes !== undefined && t('benchmarks.minutes', { count: run.metrics.durationMinutes }), run.metrics.cost && formatCost(run.metrics.cost)].filter(Boolean).join(' · ')}
          </span>
        )}
      </p>
      <p className={styles.runActions}>{children}</p>
    </div>
  );
}

/** Going to a run's own page or its files, and taking it out of the comparison. */
export function RunActions({ run, runPath, onRemove }: { run: ComparedRun; runPath: (runId: string) => string; onRemove: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <Hint content={t('compare.toRun')}>
        <IconButton label={t('compare.toRun')} variant="quiet" size="small" to={runPath(run.id)}><LinkArrowIcon /></IconButton>
      </Hint>
      {run.huggingFaceUrl && (
        <Hint content={t('compare.rawFiles')}>
          <IconButton label={t('compare.rawFiles')} variant="quiet" size="small" href={run.huggingFaceUrl}><FileIcon /></IconButton>
        </Hint>
      )}
      <Hint content={t('compare.remove')}>
        <IconButton label={t('compare.remove')} variant="quiet" size="small" onClick={onRemove}><CloseIcon /></IconButton>
      </Hint>
    </>
  );
}

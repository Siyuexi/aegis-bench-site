import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import type { RunDetail } from '../../api/types';
import { useLocale } from '../../i18n/localeContext';
import { groupedNumber } from '../../i18n/locales';
import { INSTRUCTION_PATH } from '../../routes/site';
import { CodeView } from '../../ui/code';
import { FactList } from '../../ui/content';
import content from '../../ui/content.module.css';
import { TextLink } from '../../ui/controls';
import { useDetailLayout } from '../../ui/detailLayout';
import { languageOf } from '../../ui/highlight';
import { InfoHint } from '../../ui/hint';
import { DetailSplit, DropdownDetail } from '../../ui/split';
import table from '../../ui/table.module.css';
import { VendorBadge } from '../model/ModelBadge';
import { combinationName, formatCost } from '../result/presentation';
import { RUN_OUTPUT_BLOCKS } from './blocks';
import { DetailSection } from './DetailSection';
import { HuggingFaceLink } from './HuggingFace';
import { OutcomeBadge, OutcomeText } from './Outcome';
import { FilePatch, type OutputBlockProps } from './OutputBlocks';
import styles from './RunDetail.module.css';

export function RunHeader({ run }: { run: RunDetail }) {
  const { t } = useTranslation();
  return (
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <VendorBadge model={run.model} />
        <h2 className="t-heading">{combinationName(run.model, run.harness)}</h2>
        <span className="t-small c-muted">{t('runs.attempt', { attempt: run.attempt })}</span>
        <OutcomeBadge outcome={run.outcome} />
      </div>
      <p className="t-small c-muted">{run.task.id} {run.task.title} · {t('runs.attemptOf', { attempt: run.attempt, count: run.attemptCount })}</p>
      <RunMetrics run={run} />
    </header>
  );
}

/** The figures of a run, in one format on the public site and in the console; the console adds what only it reads. */
export function RunMetrics({ run, inputTokens }: { run: RunDetail; inputTokens?: number }) {
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <>
      <FactList layout="inline" facts={[
        { label: t('runs.metrics.steps'), value: run.metrics.steps },
        ...(run.metrics.durationMinutes === undefined ? [] : [{ label: t('runs.metrics.duration'), value: t('benchmarks.minutes', { count: run.metrics.durationMinutes }) }]),
        { label: t('runs.metrics.submissions'), value: t('benchmarks.times', { count: run.metrics.submissions }) },
        ...(inputTokens === undefined ? [] : [{ label: t('runs.metrics.inputTokens'), value: groupedNumber(locale, inputTokens) }]),
        ...(run.metrics.outputTokens === undefined ? [] : [{ label: t('runs.metrics.outputTokens'), value: groupedNumber(locale, run.metrics.outputTokens) }]),
        ...(run.metrics.cost === undefined ? [] : [{ label: t('runs.metrics.cost'), value: formatCost(run.metrics.cost) }]),
        { label: t('runs.metrics.endReason'), value: t(`runs.endReason.${run.metrics.endReason}`) },
      ]} />
      {run.huggingFaceUrl && <HuggingFaceLink about={t('runs.huggingFace')} url={run.huggingFaceUrl} />}
    </>
  );
}

/** A run's tabs link the task's files where the reader can open them: the public task page, or the console's. */
type TaskFilePath = (path: string) => string;

export function InputTab({ run, filePath }: { run: RunDetail; filePath: TaskFilePath }) {
  const { t } = useTranslation();
  const { input } = run;
  return (
    <>
      <DetailSection title={t('runs.input.instruction')} about={t('runs.input.note')} aside={t('runs.input.instructionSource')}>
        <div className={content.panel}>
          <p className={clsx(styles.prose, 't-body')}>{input.instruction}</p>
          {input.reportSchema && <CodeView text={input.reportSchema} language="json" />}
        </div>
        <TextLink className="t-micro" to={filePath(INSTRUCTION_PATH)}>{t('tasks.viewFile')}</TextLink>
      </DetailSection>
      <DetailSection title={t('runs.input.environment')}>
        <FactList layout="rows" facts={input.environment} />
      </DetailSection>
      <DetailSection title={t('runs.input.harness')} about={t('runs.input.harnessNote')} aside={`${input.harness.name} · v${input.harness.version}`}>
        <TextLink className="t-micro" href={input.harness.toolDefinitionsUrl}>{t('runs.input.toolDefinitions')}</TextLink>
      </DetailSection>
    </>
  );
}

/**
 * What the model produced: the parts the run's benchmark shows, in its order, then the files the task asks for. A
 * changed file opens to its diff beside them.
 */
export function OutputTab({ run, onStep, file, onFile }: Omit<OutputBlockProps, 'squeezed'>) {
  const { t } = useTranslation();
  const squeezed = useDetailLayout() === 'split' && file !== undefined;
  return (
    <DetailSplit
      title={<span className="t-mono">{file}</span>} onClose={() => onFile(undefined)}
      detail={file === undefined ? undefined : <FilePatch run={run} path={file} />}
      list={(
        <div className={styles.output}>
          {run.outputBlocks.map(block => {
            const Block = RUN_OUTPUT_BLOCKS[block];
            return <Block key={block} run={run} onStep={onStep} file={file} onFile={onFile} squeezed={squeezed} />;
          })}
          <div className={styles.links}>
            {run.output.artifacts.map(artifact => <TextLink key={artifact.name} className="t-micro" href={artifact.url}>{t('runs.output.artifact', { name: artifact.name })}</TextLink>)}
          </div>
        </div>
      )}
    />
  );
}

/** Each check of the run with its verdict; a check opens to its rubric, its code and what the run produced, beside the list. */
export function GradingTab({ run, filePath, check, onCheck }: { run: RunDetail; filePath: TaskFilePath; check: string | undefined; onCheck: (id: string | undefined) => void }) {
  const { t } = useTranslation();
  const { grading } = run;
  const dropdown = useDetailLayout() === 'dropdown';
  const chosen = grading.checks.find(item => item.id === check);
  return (
    <>
      <div className={styles.summary}>
        <span className={styles.total}>
          <span className="t-label">{t('runs.grading.total', { count: grading.total })}</span>
          <InfoHint label={t('ui.about', { subject: t('runs.grading.checks') })}><p>{t('runs.grading.intro')}</p><p>{t('runs.grading.note')}</p></InfoHint>
        </span>
        <span className="t-micro c-ok">{t('runs.grading.passed', { count: grading.passCount })}</span>
        {grading.total > grading.passCount && <span className="t-micro c-bad">{t('runs.grading.failed', { count: grading.total - grading.passCount })}</span>}
        <TextLink className="t-micro" href={grading.codeUrl}>{t('runs.grading.downloadCode')}</TextLink>
      </div>
      <DetailSplit
        title={chosen && <><span className="t-mono c-faint">{chosen.id}</span> {chosen.title}</>} onClose={() => onCheck(undefined)}
        detail={chosen && <CheckDetail check={chosen} filePath={filePath} />}
        list={(
          <div className={clsx(table.table, styles.checks)} role="table" aria-label={t('runs.grading.checks')}>
            <div className={clsx(table.row, table.head, styles.checkRow, 't-micro c-faint')} role="row">
              <span role="columnheader">{t('runs.grading.id')}</span><span role="columnheader">{t('runs.grading.check')}</span>
              <span role="columnheader">{t('runs.grading.method')}</span><span role="columnheader">{t('runs.grading.result')}</span>
            </div>
            {grading.checks.map(item => {
              const open = check === item.id;
              return (
                <div key={item.id} role="row">
                  <button type="button" className={clsx(table.row, table.link, styles.checkRow)} onClick={() => onCheck(open ? undefined : item.id)} aria-expanded={open}>
                    <span className="t-mono c-faint">{item.id}</span>
                    <span className={clsx(styles.checkTitle, 't-small')}>{item.title}</span>
                    <span className="t-micro c-muted">{t(`runs.method.${item.method}`)}{item.samples ? t('runs.grading.samples', { count: item.samples }) : ''}</span>
                    <span className="t-micro"><OutcomeText outcome={item.passed ? 'passed' : 'failed'}>{t(`runs.outcome.${item.passed ? 'passed' : 'failed'}`)}</OutcomeText></span>
                  </button>
                  {open && dropdown && <DropdownDetail><CheckDetail check={item} filePath={filePath} /></DropdownDetail>}
                </div>
              );
            })}
          </div>
        )}
      />
    </>
  );
}

/** What a check holds beyond its row: the rubric a model review follows, the code a script runs, and what this run produced. */
export function CheckDetail({ check, filePath }: { check: RunDetail['grading']['checks'][number]; filePath: TaskFilePath }) {
  const { t } = useTranslation();
  return (
    <div className={styles.checkDetail}>
      {check.rubric && <p className="t-small c-muted">{t('runs.grading.rubric', { rubric: check.rubric })}</p>}
      {check.code && (
        <>
          <TextLink className="t-mono" to={filePath(check.code.path)}>{check.code.path}</TextLink>
          <CodeView text={check.code.source} language={languageOf(check.code.path)} />
        </>
      )}
      {!check.code && !check.rubric && <p className="t-micro c-faint">{t('runs.grading.codeInPackage')}</p>}
      {check.observed && <p className={clsx('t-micro', check.passed ? 'c-muted' : 'c-bad')}>{t('runs.grading.observed', { observed: check.observed })}</p>}
    </div>
  );
}

export function FailureTab({ run, onCheck, onStep }: { run: RunDetail; onCheck: (id: string) => void; onStep: (step: number) => void }) {
  const { t } = useTranslation();
  if (run.outcome === 'passed') {
    return <p className="t-body c-muted">{t('runs.failure.passed', { count: run.grading.total })}</p>;
  }
  if (run.outcome === 'executionFailed') {
    return <p className="t-body c-muted">{t('runs.failure.executionFailed')} <InfoHint label={t('ui.about', { subject: t('runs.tab.failure') })}>{t('runs.failure.note')}</InfoHint></p>;
  }
  if (!run.failure) {
    throw new Error(`Run ${run.id} failed without a failure record`);
  }
  const { failedChecks, review } = run.failure;
  return (
    <>
      <DetailSection title={t('runs.failure.failedChecks')} aside={t('runs.failure.failedOf', { failed: failedChecks.length, count: run.grading.total })}>
        <ul className={styles.failedList}>
          {failedChecks.map(item => (
            <li key={item.id}>
              <span className={styles.ring} aria-hidden="true" />
              <div><p><span className="t-mono c-faint">{item.id}</span> <span className="t-small">{item.title}</span></p><p className="t-micro c-muted">{item.detail}</p></div>
              <TextLink className="t-micro c-muted" onClick={() => onCheck(item.id)}>{t('runs.failure.viewCheck')}</TextLink>
            </li>
          ))}
        </ul>
      </DetailSection>
      <DetailSection title={t('runs.failure.review')} about={t('runs.failure.note')} aside={review && t('runs.failure.reviewedOn', { date: review.reviewedOn })}>
        {review ? (
          <div className={content.panel}>
            <p className="t-body">{review.text}</p>
            <p className={styles.evidence}>
              <span className="t-micro c-faint">{t('runs.failure.evidence')}</span>
              {review.evidenceSteps.map(step => <TextLink key={step} className="t-micro" onClick={() => onStep(step)}>{t('runs.step', { step })}</TextLink>)}
            </p>
          </div>
        ) : <p className="t-small c-muted">{t('runs.failure.notReviewed')}</p>}
      </DetailSection>
    </>
  );
}

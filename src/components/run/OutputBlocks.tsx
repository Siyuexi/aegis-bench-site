import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import type { RunDetail } from '../../api/types';
import { ClampedText } from '../../ui/clamp';
import content from '../../ui/content.module.css';
import { TextLink } from '../../ui/controls';
import { useDetailLayout } from '../../ui/detailLayout';
import { ArrowIcon } from '../../ui/icons';
import { PatchView } from '../../ui/patch';
import { DropdownDetail } from '../../ui/split';
import { ChangeSize } from './ChangeSize';
import { DetailSection } from './DetailSection';
import styles from './OutputBlocks.module.css';

/**
 * A block's part of a run's output tab: the run, the trajectory to open at a step the block points to, the changed
 * file opened beside the blocks and how to open another, and whether that pane squeezes the blocks.
 */
export interface OutputBlockProps {
  run: RunDetail;
  onStep: (step: number) => void;
  file: string | undefined;
  onFile: (path: string | undefined) => void;
  squeezed: boolean;
}

/** The files the last submission changed, as a pull request lists them: each opens to its diff, and the patch downloads. */
export function SubmittedFiles({ run, file: opened, onFile }: OutputBlockProps) {
  const { t } = useTranslation();
  const { submission, patchUrl } = run.output;
  const dropdown = useDetailLayout() === 'dropdown';
  return (
    <DetailSection title={t('runs.output.submission')} about={t('runs.output.note')} aside={t('runs.output.submissionAside', { attempt: submission.attempt, step: submission.step, count: submission.files.length })}>
      <ul className={styles.files}>
        {submission.files.map(file => {
          const open = file.path === opened;
          return (
            <li key={file.path}>
              <button type="button" className={styles.file} aria-expanded={open} onClick={() => onFile(open ? undefined : file.path)}>
                <span className={styles.chevron}><ArrowIcon direction="right" /></span>
                <span className={clsx(styles.path, 't-mono')}>{file.path}</span>
                <ChangeSize additions={file.additions} deletions={file.deletions} />
              </button>
              {open && dropdown && <DropdownDetail><FilePatch run={run} path={file.path} /></DropdownDetail>}
            </li>
          );
        })}
      </ul>
      <TextLink className="t-micro" href={patchUrl}>{t('runs.output.downloadPatch')}</TextLink>
    </DetailSection>
  );
}

/** A changed file's diff, or a note that the patch to download holds it. */
export function FilePatch({ run, path }: { run: RunDetail; path: string }) {
  const { t } = useTranslation();
  const file = run.output.submission.files.find(candidate => candidate.path === path);
  if (!file) {
    throw new Error(`run ${run.id} changed no file ${path}`);
  }
  return file.patch ? <PatchView text={file.patch.join('\n')} path={file.path} /> : <p className="t-micro c-faint">{t('runs.output.fullPatch')}</p>;
}

/** The agent's final reply, with the step of the trajectory it was said in; kept to a line while a pane squeezes it. */
export function FinalReply({ run, onStep, squeezed }: OutputBlockProps) {
  const { t } = useTranslation();
  const { finalReply } = run.output;
  return (
    <DetailSection title={t('runs.output.finalReply')} aside={t('runs.step', { step: finalReply.step })}>
      <div className={content.panel}>{squeezed ? <ClampedText className="t-body">{finalReply.text}</ClampedText> : <p className="t-body">{finalReply.text}</p>}</div>
      <TextLink className="t-micro" onClick={() => onStep(finalReply.step)}>{t('runs.output.inTrajectory')}</TextLink>
    </DetailSection>
  );
}

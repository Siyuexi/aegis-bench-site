import { useTranslation } from 'react-i18next';
import type { RunDetail } from '../../api/types';
import content from '../../ui/content.module.css';
import { TextLink } from '../../ui/controls';
import { ArrowIcon } from '../../ui/icons';
import { PatchView } from '../../ui/patch';
import { ChangeSize } from './ChangeSize';
import { DetailSection } from './DetailSection';
import styles from './OutputBlocks.module.css';

/** A block's part of a run's output tab: the run, and the trajectory to open at a step the block points to. */
export interface OutputBlockProps {
  run: RunDetail;
  onStep: (step: number) => void;
}

/** The files the last submission changed, each opening in place to its diff, and the patch to download. */
export function SubmittedFiles({ run }: OutputBlockProps) {
  const { t } = useTranslation();
  const { submission, patchUrl } = run.output;
  return (
    <DetailSection title={t('runs.output.submission')} about={t('runs.output.note')} aside={t('runs.output.submissionAside', { attempt: submission.attempt, step: submission.step, count: submission.files.length })}>
      <ul className={styles.files}>
        {submission.files.map(file => (
          <li key={file.path}>
            {/* A file shows its size until opened to its diff, as a pull request lists it. */}
            <details>
              <summary>
                <span className={styles.chevron}><ArrowIcon direction="right" /></span>
                <span className="t-mono">{file.path}</span>
                <ChangeSize additions={file.additions} deletions={file.deletions} />
              </summary>
              {file.patch ? <PatchView text={file.patch.join('\n')} path={file.path} /> : <p className="t-micro c-faint">{t('runs.output.fullPatch')}</p>}
            </details>
          </li>
        ))}
      </ul>
      <TextLink className="t-micro" href={patchUrl}>{t('runs.output.downloadPatch')}</TextLink>
    </DetailSection>
  );
}

/** The agent's final reply, with the step of the trajectory it was said in. */
export function FinalReply({ run, onStep }: OutputBlockProps) {
  const { t } = useTranslation();
  const { finalReply } = run.output;
  return (
    <DetailSection title={t('runs.output.finalReply')} aside={t('runs.step', { step: finalReply.step })}>
      <div className={content.panel}><p className="t-body">{finalReply.text}</p></div>
      <TextLink className="t-micro" onClick={() => onStep(finalReply.step)}>{t('runs.output.inTrajectory')}</TextLink>
    </DetailSection>
  );
}

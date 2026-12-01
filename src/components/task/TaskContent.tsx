import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import type { ConsoleTaskDetail, ReferenceFile, TaskGrading } from '../../api/types';
import { CodeView } from '../../ui/code';
import { FactList, HintedHeading, Tag } from '../../ui/content';
import content from '../../ui/content.module.css';
import { languageOf } from '../../ui/highlight';
import { InfoHint } from '../../ui/hint';
import { ArrowIcon } from '../../ui/icons';
import { SourceFile } from '../../ui/source';
import { DetailSplit, DropdownDetail } from '../../ui/split';
import { formatSize } from './files';
import styles from './TaskContent.module.css';

/*
 * What a task is: the text and environment the agent gets, how its grading decides, and the answers the public site
 * withholds.
 */

export function TaskContentTab({ task }: { task: ConsoleTaskDetail }) {
  const { t } = useTranslation();
  return (
    <div className={styles.columns}>
      <div className={styles.main}>
        <section className={clsx(content.panel, styles.panel)}>
          <HintedHeading rank="h2" className="t-heading" title={t('console.task.content.instruction')} about={t('console.task.content.instructionNote')} />
          <p className={clsx(styles.prose, 't-body')}>{task.instruction}</p>
          {task.reportSchema && (
            <>
              <h3 className="t-label">{t('console.task.content.reportSchema')}</h3>
              <CodeView text={task.reportSchema} language="json" />
            </>
          )}
        </section>
        <section className={clsx(content.panel, styles.panel)}>
          <h2 className="t-heading">{t('console.task.content.tools')}</h2>
          <div className={styles.chips}>{task.tools.map(tool => <span key={tool} className={clsx(styles.chip, 't-mono')}>{tool}</span>)}</div>
        </section>
      </div>
      <aside className={styles.aside}>
        <section className={clsx(content.panel, styles.panel)}>
          <h2 className="t-heading">{t('console.task.content.environment')}</h2>
          <FactList layout="stacked" facts={task.environment} />
        </section>
        <section className={clsx(content.panel, styles.panel)}>
          <HintedHeading rank="h2" className="t-heading" title={t('console.task.content.acceptance')} about={t('console.task.content.acceptanceNote')} />
          <ul className={styles.points}>
            {task.acceptance.map(point => <li key={point.checkId}><span className="t-small">{point.requirement}</span><span className="t-mono c-faint">{point.checkId}</span></li>)}
          </ul>
        </section>
      </aside>
    </div>
  );
}

/**
 * How a task is graded: its rule, how the verifier runs, and its checks; a check opens to its code beside the list, or
 * under its row where there is no room.
 */
export function TaskGradingDetail({ grading, open, onOpen }: { grading: TaskGrading; open: string | undefined; onOpen: (check: string | undefined) => void }) {
  const { t } = useTranslation();
  const chosen = grading.checks.find(check => check.id === open);
  return (
    <div className={styles.columns}>
      <div className={styles.main}>
        <section className={clsx(content.panel, styles.panel)}>
          <h2 className="t-heading">{t('console.task.grading.rule')}</h2>
          <p className="t-body">{grading.passRule}</p>
        </section>
        <section className={styles.section}>
          <h2 className="t-heading">{t('console.task.grading.checks')}</h2>
          <DetailSplit
            title={chosen && <><span className="t-mono c-faint">{chosen.id}</span> {chosen.title}</>} onClose={() => onOpen(undefined)}
            detail={chosen && <CheckCode check={chosen} />}
            list={(
              <ul className={styles.checks}>
                {grading.checks.map(check => {
                  const current = check.id === open;
                  return (
                    <li key={check.id}>
                      <button type="button" className={styles.check} aria-expanded={current} onClick={() => onOpen(current ? undefined : check.id)}>
                        <span className="t-mono c-faint">{check.id}</span>
                        <span className={clsx(styles.path, 't-small')}>{check.title}</span>
                        <span className={styles.checkMeta}>
                          {check.samples !== undefined && <span className="t-micro c-faint">{t('console.task.grading.samples', { count: check.samples })}</span>}
                          <Tag>{t(`runs.method.${check.method}`)}</Tag>
                        </span>
                      </button>
                      <DropdownDetail open={current}><CheckCode check={check} /></DropdownDetail>
                    </li>
                  );
                })}
              </ul>
            )}
          />
        </section>
      </div>
      <aside className={styles.aside}>
        <section className={clsx(content.panel, styles.panel)}>
          <h2 className="t-heading">{t('console.task.grading.verifier')}</h2>
          <FactList layout="stacked" facts={grading.verifier} />
        </section>
      </aside>
    </div>
  );
}

/** The code a check runs, numbered and coloured by its language. */
function CheckCode({ check }: { check: TaskGrading['checks'][number] }) {
  return (
    <>
      <span className="t-mono c-muted">{check.code.path}</span>
      <CodeView text={check.code.source} language={languageOf(check.code.path)} />
    </>
  );
}

/**
 * The reference answer's files, listed by name, size and why the public site withholds them; a file opens to its text
 * beside the list, or under its row where there is no room.
 */
export function TaskReferenceFiles({ files, open, onOpen }: { files: ReferenceFile[]; open: string | undefined; onOpen: (path: string | undefined) => void }) {
  const { t } = useTranslation();
  const chosen = files.find(({ file }) => file.path === open);
  return (
    <DetailSplit
      title={chosen && <span className="t-mono">{chosen.file.path}</span>} onClose={() => onOpen(undefined)}
      detail={chosen && <ReferenceText file={chosen.file} />}
      list={(
        <ul className={styles.references}>
          {files.map(({ reason, file }) => {
            const current = file.path === open;
            return (
              <li key={file.path}>
                <div className={styles.reference}>
                  <button type="button" className={styles.fileHead} aria-expanded={current} onClick={() => onOpen(current ? undefined : file.path)}>
                    <span className={styles.chevron}><ArrowIcon direction="right" /></span>
                    <span className={clsx(styles.path, 't-mono')}>{file.path}</span>
                    <span className="t-micro c-faint">{formatSize(file.size)}</span>
                  </button>
                  <span className={styles.reason}>
                    <Tag>{t(`console.task.reference.reason.${reason}`)}</Tag>
                    <InfoHint label={t('ui.about', { subject: t(`console.task.reference.reason.${reason}`) })}>{t(`console.task.reference.note.${reason}`)}</InfoHint>
                  </span>
                </div>
                <DropdownDetail open={current}><ReferenceText file={file} /></DropdownDetail>
              </li>
            );
          })}
        </ul>
      )}
    />
  );
}

/** A reference file's text: a patch as a diff, any other file as numbered source. */
export function ReferenceText({ file }: { file: ReferenceFile['file'] }) {
  const { t } = useTranslation();
  return file.text === undefined ? <p className="t-micro c-faint">{t('tasks.binary')}</p> : <SourceFile path={file.path} text={file.text} />;
}

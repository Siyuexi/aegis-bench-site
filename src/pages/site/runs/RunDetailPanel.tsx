import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useRun, useTrace, useTrajectoryPage, type TimelineLegend } from '../../../api/client';
import { HuggingFaceBoundary } from '../../../components/run/HuggingFace';
import { OUTCOME_LEGEND_KEY } from '../../../components/run/OutcomeLegend';
import { RunHeader } from '../../../components/run/RunDetail';
import { RunTabRow, RunViewTab } from '../../../components/run/RunTabs';
import type { TrajectorySource } from '../../../components/trajectory/TrajectoryView';
import { RUN_TABS, defaultRunTab, type RunView } from '../../../routes/runRecords';
import { taskFilesPath } from '../../../routes/site';
import { Loading } from '../../../ui/content';
import { DetailLayoutContext } from '../../../ui/detailLayout';
import styles from './RunDetailPanel.module.css';

/**
 * One run's five views: what the model received, what it produced, how it was graded, why it failed and its trajectory.
 * The panel is already one of the page's columns, so what a view opens drops down under its row.
 */
export function RunDetailPanel({ runId, legend, view, onView }: { runId: string; legend: TimelineLegend; view: Partial<RunView>; onView: (view: RunView) => void }) {
  const { t } = useTranslation();
  const run = useRun(runId);
  const tab = view.tab ?? defaultRunTab(run);
  const source: TrajectorySource = { usePage: (offset, pageSize) => useTrajectoryPage(runId, offset, pageSize), useTrace: () => useTrace(runId) };
  return (
    <div className={styles.root}>
      <RunHeader run={run} />
      <RunTabRow
        run={run} tabs={RUN_TABS} current={tab} className={styles.tabs} label={t('runs.detailLabel')} labelOf={item => t(`runs.tab.${item}`)}
        onSelect={item => onView({ tab: item })}
      />
      <div className={styles.content} role="tabpanel">
        <HuggingFaceBoundary resetKey={runId}>
          <Suspense fallback={<Loading />}>
            <DetailLayoutContext value="dropdown">
              <RunViewTab
                run={run} tab={tab} view={view} legend={legend} legendKey={OUTCOME_LEGEND_KEY} source={source} onView={onView}
                filePath={path => taskFilesPath(run.benchmark.id, run.task.id, path)}
              />
            </DetailLayoutContext>
          </Suspense>
        </HuggingFaceBoundary>
      </div>
    </div>
  );
}

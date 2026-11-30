import { useSearchParams } from 'react-router-dom';
import { useTaskGrading, useTaskReference } from '../../../api/consoleClient';
import type { ConsoleTaskDetail } from '../../../api/types';
import { TaskGradingDetail, TaskReferenceFiles } from '../../../components/task/TaskContent';
import { searchOf } from '../../../routes/address';
import { TASK_PAGE_PARAMS, type TaskPageView } from '../../../routes/consoleTasks';

export function TaskGradingTab({ task }: { task: ConsoleTaskDetail }) {
  const grading = useTaskGrading(task.benchmark.id, task.id);
  return <TaskGradingDetail grading={grading} />;
}

/** The reference answer's files beside the one the address opens, as the files tab lists the task's. */
export function TaskReferenceTab({ task, view }: { task: ConsoleTaskDetail; view: TaskPageView }) {
  const [, setParams] = useSearchParams();
  const files = useTaskReference(task.benchmark.id, task.id);
  return (
    <TaskReferenceFiles
      files={files} open={view.file}
      onOpen={file => setParams(searchOf(TASK_PAGE_PARAMS, { ...view, tab: 'reference', file }), { replace: true, preventScrollReset: true })}
    />
  );
}

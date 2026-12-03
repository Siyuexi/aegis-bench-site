import { clsx } from 'clsx';
import type { TimelineMark, TrajectoryStep } from '../../api/types';
import { languageOf } from '../../ui/highlight';
import { NodeId, PathText } from '../../ui/name';
import { ArgumentCode } from './ArgumentCode';
import { argumentRenderOf, fileOf, type ArgumentRender } from './arguments';
import { textOf } from './steps';
import styles from './AtifStep.module.css';

/*
 * A trajectory step as ATIF records it. Its row names it by its own fields, and opened it lists every field under its
 * own name and nested as the record nests it; nothing is renamed or summarised. A tool call's argument that the
 * framework writes as source or as a path shows as such, and a number as a number.
 */

/** A tool call, as the arguments of its record are written. */
interface Call {
  function_name: string;
  arguments: object;
}

/** How a record's values are shown: under a call by the framework's row for the tool and the field, and the fields that name a node. */
interface Rendering {
  agent: string | undefined;
  call: Call | undefined;

  /** The record's fields whose every value is a node's id */
  nodeFields: string[];
}

/** A step's row: its step_id, source, each tool call's function_name and the first line of its message; the server's mark colours a submission's calls. */
export function AtifStepSummary({ step, mark }: { step: TrajectoryStep; mark?: TimelineMark }) {
  return (
    <span className={styles.summary}>
      <span className={clsx(styles.id, 't-mono c-faint')}>{step.step_id}</span>
      <span className="t-mono c-muted">{step.source}</span>
      {step.tool_calls?.map(call => (
        <span key={call.tool_call_id} className={clsx(styles.call, mark === 'submitPassed' && styles.passed, mark === 'submitFailed' && styles.failed, 't-mono')}>{call.function_name}</span>
      ))}
      <span className={clsx(styles.message, 't-small')}>{textOf(step.message).split('\n')[0]}</span>
    </span>
  );
}

/** Every field of a record under its own name; a call's arguments are shown as its tool takes them. */
export function AtifFields({ record, agent, call, nodeFields = [] }: { record: object } & Partial<Rendering>) {
  return (
    <dl className={styles.fields}>
      {Object.entries(record).map(([name, value]) => (
        <div key={name} className={styles.field}>
          <dt className="t-mono c-faint">{name}</dt>
          <dd className={styles.value}><AtifValue name={name} value={value} agent={agent} call={call} nodeFields={nodeFields} /></dd>
        </div>
      ))}
    </dl>
  );
}

/** A field's value: a record's fields, a list's items in order, or the value as written. */
export function AtifValue({ name, value, agent, call, nodeFields = [] }: { name: string; value: unknown } & Partial<Rendering>) {
  if (Array.isArray(value)) {
    return <ol className={styles.items}>{value.map((item, index) => <li key={index}><AtifValue name={name} value={item} agent={agent} call={call} nodeFields={nodeFields} /></li>)}</ol>;
  }
  if (value !== null && typeof value === 'object') {
    return <AtifFields record={value} agent={agent} call={isCall(value) ? value : call} nodeFields={nodeFields} />;
  }
  if (typeof value === 'number') {
    return <pre className={styles.scalar}><span className={styles.number}>{String(value)}</span></pre>;
  }
  if (typeof value === 'boolean') {
    return <pre className={styles.scalar}>{String(value)}</pre>;
  }
  if (typeof value === 'string' && nodeFields.includes(name)) {
    return <NodeId id={value} />;
  }
  const render = call && typeof value === 'string' ? argumentRenderOf(call, agent, name) : undefined;
  return typeof value === 'string' ? <Argument text={value} render={render} file={call && fileOf(call)} /> : <pre className={styles.scalar}>{String(value)}</pre>;
}

const isCall = (value: object): value is Call => 'function_name' in value && 'arguments' in value;

/** A value in its argument's shape: source in its language, a path as a path, or the text as written. */
function Argument({ text, render, file }: { text: string; render: ArgumentRender | undefined; file: string | undefined }) {
  if (render?.kind === 'path') {
    return <PathText text={text} />;
  }
  const language = render?.kind === 'source' ? (render.language === 'fromFile' ? (file === undefined ? undefined : languageOf(file)) : render.language) : undefined;
  return language === undefined ? <pre className={styles.scalar}>{text}</pre> : <ArgumentCode text={text} language={language} />;
}

import type { WorldChange } from '../../api/types';
import { EdgeArrowIcon } from '../../ui/icons';
import { NodeId } from '../../ui/name';
import styles from './ChangeDetail.module.css';

/** What a change says beyond its kind, written as the footprint records it; an edge is its two ends with an arrow the way it runs. */
export function ChangeDetail({ change }: { change: WorldChange }) {
  switch (change.type) {
    case 'addNode': return <NodeId id={change.node.id} />;
    case 'removeNode': return <NodeId id={change.node} />;
    case 'setNode': return <><NodeId id={change.node} />{[...(change.status ? [`status=${change.status}`] : []), ...Object.entries(change.attrs ?? {}).map(([name, value]) => `${name}=${JSON.stringify(value)}`)].map((text, index) => <span key={index}>{`  ${text}`}</span>)}</>;
    case 'addEdge':
    case 'removeEdge': return <span className={styles.edge}><NodeId id={change.edge.from} /><EdgeArrowIcon direction="right" /><NodeId id={change.edge.to} /></span>;
  }
}

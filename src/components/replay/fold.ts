import type { TouchKind, WorldLayer, WorldNode } from '../../api/types';
import type { ReplayFrame } from './frame';
import { MONO_ADVANCE } from './layout';

/*
 * The footprint's folding, which keeps the reader's eye on the current step. In a tree layer, what the current step
 * touches or changes stays open with every node it sits in, and so does what the agent has only seen, which hints at
 * what it may turn to next; what earlier steps read or wrote is folded. The nodes a parent folds share one row, a fold
 * group, which counts the leaves it holds by how the run touched them and opens a level at a time; the levels the
 * reader opens stay open from step to step.
 */

/** A fold group's row: the folded children of one parent, or the folded roots of one layer. */
export interface FoldGroup {
  /** What opens the group in the address: the parent's id, or the layer's roots' key */
  key: string;

  /** How many of the leaves the group holds the run read, wrote or only saw */
  counts: Record<TouchKind, number>;
}

/** The ids the rows take, which no world node takes, and the key that opens a layer's folded roots. */
export const FOLD_ROW_PREFIX = 'fold ';
export const ROOTS_KEY_PREFIX = 'roots ';

/** The order a fold group counts its leaves in: what was read and written first, then what was only seen. */
export const FOLD_KINDS: TouchKind[] = ['read', 'write', 'seen'];

/** A fold group's row as FoldGroup.module.css draws it: its padding, its icon and the gaps, and each count's cell before its digits. */
export const FOLD_PADDING = 8;
export const FOLD_ICON = 16;
export const FOLD_GAP = 8;
export const FOLD_CELL = 8;
export const FOLD_CELL_GAP = 4;

/** The width of a fold group's row: its icon, then each count the group has, a cell and the count's digits. */
export function foldGroupWidth(group: FoldGroup): number {
  const counts = FOLD_KINDS.filter(kind => group.counts[kind] > 0).map(kind => String(group.counts[kind]).length);
  return Math.ceil(2 * FOLD_PADDING + FOLD_ICON + counts.reduce((sum, digits) => sum + FOLD_GAP + FOLD_CELL + FOLD_CELL_GAP + digits * MONO_ADVANCE, 0));
}

/**
 * The footprint's nodes with what the step does not hold open folded away: the nodes left in view, each fold group's
 * row after them, and the groups by their rows' ids. Only tree layers fold.
 */
export function foldedFootprint(nodes: WorldNode[], frame: ReplayFrame, layers: WorldLayer[], opened: ReadonlySet<string>): { nodes: WorldNode[]; groups: Map<string, FoldGroup> } {
  const trees = new Set(layers.filter(layer => layer.shape === 'tree').map(layer => layer.id));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const parentOf = (node: WorldNode) => (node.parent === undefined ? undefined : byId.get(node.parent));
  const keyOf = (node: WorldNode) => parentOf(node)?.id ?? `${ROOTS_KEY_PREFIX}${node.layer}`;
  const held = new Set<string>();
  for (const node of nodes) {
    if (!trees.has(node.layer) || frame.current.has(node.id) || frame.changes.has(node.id) || frame.history.get(node.id) === 'seen') {
      for (let at: WorldNode | undefined = node; at !== undefined && !held.has(at.id); at = parentOf(at)) {
        held.add(at.id);
      }
    }
  }
  // A node is in view when the step holds it open, or when the reader opened the level it lies on under a node in view.
  const inView = new Map<string, boolean>();
  const shown = (node: WorldNode): boolean => {
    const known = inView.get(node.id);
    if (known !== undefined) {
      return known;
    }
    const parent = parentOf(node);
    const value = held.has(node.id) || ((parent === undefined || shown(parent)) && opened.has(keyOf(node)));
    inView.set(node.id, value);
    return value;
  };
  const parents = new Set(nodes.flatMap(node => parentOf(node)?.id ?? []));
  const groups = new Map<string, FoldGroup & { row: WorldNode }>();
  for (const node of nodes.filter(candidate => !shown(candidate))) {
    let top = node;
    for (let parent = parentOf(top); parent !== undefined && !shown(parent); parent = parentOf(parent)) {
      top = parent;
    }
    const key = keyOf(top);
    const group = groups.get(key) ?? {
      key, counts: { seen: 0, read: 0, write: 0 },
      row: { id: `${FOLD_ROW_PREFIX}${key}`, layer: node.layer, type: 'fold', label: '', parent: parentOf(top)?.id },
    };
    const kind = frame.history.get(node.id);
    if (kind !== undefined && !parents.has(node.id)) {
      group.counts[kind] += 1;
    }
    groups.set(key, group);
  }
  return {
    nodes: [...nodes.filter(shown), ...[...groups.values()].map(group => group.row)],
    groups: new Map([...groups.values()].map(({ row, key, counts }) => [row.id, { key, counts }])),
  };
}

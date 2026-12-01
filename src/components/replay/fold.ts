import type { TouchKind, WorldLayer, WorldNode } from '../../api/types';
import { strongerKind, type ReplayFrame } from './frame';
import { MONO_ADVANCE } from './layout';

/*
 * The footprint's folding, which keeps the reader's eye on what the run touched last. In a tree layer every root stays
 * in view, and so does what the current step touches or changes with every node it sits in. Below that, each parent
 * keeps in view the few children the run touched most recently of each kind, visible, read and written apart; the rest
 * share one row, a fold group, which counts the leaves it holds by how the run touched them. A reader opens a group to
 * see all of its parent's children, until the step changes.
 */

/** A fold group's row: the folded children of one parent. */
export interface FoldGroup {
  /** The parent whose children the group folds, which opening it names */
  key: string;

  /** How many of the leaves the group holds the run read, wrote or only saw */
  counts: Record<TouchKind, number>;
}

/** The ids the rows take, which no world node takes. */
export const FOLD_ROW_PREFIX = 'fold ';

/** How many children of each kind a parent keeps in view at first, and the least and most a reader can ask for. */
export const FOLD_KEEP = 3;
export const FOLD_KEEP_MIN = 1;
export const FOLD_KEEP_MAX = 20;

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
 * row after them, and the groups by their rows' ids. `lastStep` gives the last step that touched each node, `keep` how
 * many children of each kind a parent keeps, and `opened` the parents whose groups the reader opened. Only tree layers
 * fold.
 */
export function foldedFootprint(nodes: WorldNode[], frame: ReplayFrame, layers: WorldLayer[], lastStep: ReadonlyMap<string, number>, keep: number, opened: ReadonlySet<string>): { nodes: WorldNode[]; groups: Map<string, FoldGroup> } {
  const trees = new Set(layers.filter(layer => layer.shape === 'tree').map(layer => layer.id));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const children = Map.groupBy(nodes.filter(node => node.parent !== undefined && byId.has(node.parent)), node => node.parent ?? '');
  const parentOf = (node: WorldNode) => (node.parent === undefined ? undefined : byId.get(node.parent));
  const held = new Set<string>();
  for (const node of nodes) {
    if (!trees.has(node.layer) || parentOf(node) === undefined || frame.current.has(node.id) || frame.changes.has(node.id)) {
      for (let at: WorldNode | undefined = node; at !== undefined && !held.has(at.id); at = parentOf(at)) {
        held.add(at.id);
      }
    }
  }
  // A child's kind and recency are its own when it is a leaf, and the strongest and latest of what it holds when it is a parent.
  const leaves = new Map<string, WorldNode[]>();
  const leavesOf = (node: WorldNode): WorldNode[] => {
    const known = leaves.get(node.id);
    if (known) {
      return known;
    }
    const own = children.get(node.id);
    const found = own ? own.flatMap(leavesOf) : [node];
    leaves.set(node.id, found);
    return found;
  };
  const kindOf = (node: WorldNode) => leavesOf(node).reduce<TouchKind | undefined>((kind, leaf) => {
    const touched = frame.history.get(leaf.id);
    return touched === undefined ? kind : strongerKind(kind, touched);
  }, undefined);
  const recencyOf = (node: WorldNode) => Math.max(...leavesOf(node).map(leaf => lastStep.get(leaf.id) ?? -1));
  const shown = new Set<string>();
  const groups = new Map<string, FoldGroup & { row: WorldNode }>();
  const visit = (node: WorldNode) => {
    shown.add(node.id);
    const own = children.get(node.id) ?? [];
    const kept = new Set(own.filter(child => held.has(child.id) || opened.has(node.id)).map(child => child.id));
    const ranked = own.filter(child => !kept.has(child.id)).map(child => ({ child, kind: kindOf(child), recency: recencyOf(child) }));
    for (const kind of FOLD_KINDS) {
      ranked.filter(entry => entry.kind === kind).toSorted((a, b) => b.recency - a.recency).slice(0, keep).forEach(({ child }) => kept.add(child.id));
    }
    const folded = own.filter(child => !kept.has(child.id));
    if (folded.length > 0) {
      const counts = { seen: 0, read: 0, write: 0 };
      folded.flatMap(leavesOf).forEach(leaf => {
        const kind = frame.history.get(leaf.id);
        if (kind !== undefined) {
          counts[kind] += 1;
        }
      });
      groups.set(node.id, { key: node.id, counts, row: { id: `${FOLD_ROW_PREFIX}${node.id}`, layer: node.layer, type: 'fold', label: '', parent: node.id } });
    }
    own.filter(child => kept.has(child.id)).forEach(visit);
  };
  nodes.filter(node => parentOf(node) === undefined).forEach(visit);
  return {
    nodes: [...nodes.filter(node => shown.has(node.id)), ...[...groups.values()].map(group => group.row)],
    groups: new Map([...groups.values()].map(({ row, key, counts }) => [row.id, { key, counts }])),
  };
}

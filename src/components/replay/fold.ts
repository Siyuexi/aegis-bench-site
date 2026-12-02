import { touchKindValues } from '../../api/schema';
import type { TouchKind, WorldLayer, WorldNode } from '../../api/types';
import { strongerKind, type ReplayFrame } from './frame';
import { MONO_ADVANCE, childrenOf } from './layout';

/*
 * The footprint's folding, which keeps the reader's eye on what the run touched last. What stands at the root of a
 * tree or groups layer and holds nothing sits in the layer's root directory, `./`, which folds like any other. Every
 * root stays in view, and so does what the current step touches or changes. Below that, each parent keeps in view
 * the few children the run touched most recently of each kind, visible, read and written apart; the rest share one
 * row, a fold group, which counts the leaves it holds by how the run touched them. Directories keep N in view between
 * them: every one the current step touched stays and takes its place, and the rest keep the places left, the latest
 * first. A directory the current step read
 * or wrote whole folds at once into a group of the current step, which keeps out only what the step touched more
 * strongly, a few of each kind. A reader opens a group to see all of its parent's children, until the step changes.
 */

/** A fold group's row: the folded children of one parent. */
export interface FoldGroup {
  /** The parent whose children the group folds, which opening it names */
  key: string;

  /** How many of the leaves the group holds the run read, wrote or only saw: in the current step, when it is the current step's */
  counts: Record<TouchKind, number>;

  /** Whether the group holds what the current step read or wrote in a directory it read or wrote whole */
  current: boolean;
}

/** The ids the rows take, which no world node takes. */
export const FOLD_ROW_PREFIX = 'fold ';

/** The id a layer's root directory takes, which no world node takes, and the name it is drawn with. */
export const ROOT_PREFIX = 'root ';
export const ROOT_LABEL = './';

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

/** Whether a node is a layer's root directory, which the world does not have. */
export function isRootDirectory(id: string): boolean {
  return id.startsWith(ROOT_PREFIX);
}

/**
 * The nodes with every node of a tree or groups layer that stands at the root and holds none of them moved into the
 * layer's root directory, which comes first in its layer: in the footprint, a database the agent only saw is drawn
 * with the files at the root, not as an empty box.
 */
export function rootedNodes(nodes: WorldNode[], layers: WorldLayer[]): WorldNode[] {
  const rooted = new Set(layers.filter(layer => layer.shape !== 'graph').map(layer => layer.id));
  const holding = new Set(childrenOf(nodes).keys());
  const loose = (node: WorldNode) => rooted.has(node.layer) && node.parent === undefined && !holding.has(node.id);
  const roots = layers.filter(layer => nodes.some(node => node.layer === layer.id && loose(node)))
    .map(layer => ({ id: `${ROOT_PREFIX}${layer.id}`, layer: layer.id, type: 'directory', label: ROOT_LABEL }));
  return [...roots, ...nodes.map(node => (loose(node) ? { ...node, parent: `${ROOT_PREFIX}${node.layer}` } : node))];
}

/** Each node's leaves, the node itself when it holds nothing, among the children given; worked out once per node. */
function leavesIn(children: Map<string, WorldNode[]>): (node: WorldNode) => WorldNode[] {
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
  return leavesOf;
}

const strength = (kind: TouchKind | undefined) => (kind === undefined ? -1 : touchKindValues.indexOf(kind));

/**
 * The footprint's nodes with what the step does not hold open folded away: the nodes left in view, each parent's
 * children in the order they are drawn in, and each fold group's row after them, with the groups by their rows' ids.
 * `nodes` and `world` are the footprint's nodes and the world's, both rooted; `lastStep` gives the last step that
 * touched each node, `keep` how many children of each kind a parent keeps, and `opened` the parents whose groups the
 * reader opened. Tree layers fold, and every layer's root directory, unless the layer is drawn whole.
 */
export function foldedFootprint(nodes: WorldNode[], world: WorldNode[], frame: ReplayFrame, layers: WorldLayer[], lastStep: ReadonlyMap<string, number>, keep: number, opened: ReadonlySet<string>): { nodes: WorldNode[]; groups: Map<string, FoldGroup> } {
  const trees = new Set(layers.filter(layer => layer.shape === 'tree' && !layer.drawnWhole).map(layer => layer.id));
  const whole = new Set(layers.filter(layer => layer.drawnWhole).map(layer => layer.id));
  const folds = (node: WorldNode) => trees.has(node.layer) || (isRootDirectory(node.id) && !whole.has(node.layer));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const children = childrenOf(nodes);
  const leavesOf = leavesIn(children);
  const worldLeavesOf = leavesIn(childrenOf(world));
  const worldById = new Map(world.map(node => [node.id, node]));
  const held = new Set<string>();
  for (const id of [...frame.current.keys(), ...frame.changes.keys()]) {
    for (let at = byId.get(id); at !== undefined && !held.has(at.id); at = at.parent === undefined ? undefined : byId.get(at.parent)) {
      held.add(at.id);
    }
  }
  // A directory the step read or wrote whole, every file in it as the world has it: read when the step read any of them, written when it wrote them all.
  const wholeKind = (node: WorldNode): TouchKind | undefined => {
    const own = worldById.get(node.id);
    const leaves = own && children.has(node.id) ? worldLeavesOf(own) : [];
    const kinds = leaves.map(leaf => frame.current.get(leaf.id));
    if (leaves.length < 2 || !kinds.every(kind => kind === 'read' || kind === 'write')) {
      return undefined;
    }
    return kinds.includes('read') ? 'read' : 'write';
  };
  // A child's kind and recency are its own when it is a leaf, and the strongest and latest of what it holds when it is a parent.
  const kindIn = (kinds: ReadonlyMap<string, TouchKind>) => (node: WorldNode) => leavesOf(node).reduce<TouchKind | undefined>((kind, leaf) => {
    const touched = kinds.get(leaf.id);
    return touched === undefined ? kind : strongerKind(kind, touched);
  }, undefined);
  const [kindOf, currentKindOf] = [kindIn(frame.history), kindIn(frame.current)];
  const recencyOf = (node: WorldNode) => Math.max(...leavesOf(node).map(leaf => lastStep.get(leaf.id) ?? -1));
  // Files are drawn what the current step touched first, then what was written, read and seen, the latest first in each.
  const drawnOrder = (a: WorldNode, b: WorldNode) => strength(frame.current.get(b.id)) - strength(frame.current.get(a.id))
    || strength(kindOf(b)) - strength(kindOf(a)) || recencyOf(b) - recencyOf(a);
  const ordered: WorldNode[] = [];
  const groups = new Map<string, FoldGroup & { row: WorldNode }>();
  // Within a directory the step read or wrote whole, `collapsed` is how; only stronger touches and changes stand out.
  const visit = (node: WorldNode, collapsed: TouchKind | undefined) => {
    ordered.push(node);
    const own = children.get(node.id) ?? [];
    const inner = new Map<string, TouchKind | undefined>();
    const ranked: { child: WorldNode; kind: TouchKind | undefined; recency: number }[] = [];
    const earlierDirectories: WorldNode[] = [];
    let currentDirectories = 0;
    const stronger = (child: WorldNode) => strength(currentKindOf(child)) > strength(collapsed) || frame.changes.has(child.id);
    for (const child of own) {
      const directory = children.has(child.id);
      const whole = collapsed === undefined && folds(child) ? wholeKind(child) : undefined;
      if (whole !== undefined) {
        inner.set(child.id, whole);
        currentDirectories += 1;
      } else if (!folds(node) || opened.has(node.id)) {
        inner.set(child.id, collapsed);
      } else if (collapsed !== undefined) {
        if (directory && leavesOf(child).some(stronger)) {
          inner.set(child.id, collapsed);
        } else if (stronger(child)) {
          ranked.push({ child, kind: currentKindOf(child), recency: 0 });
        }
      } else if (directory) {
        if (held.has(child.id)) {
          inner.set(child.id, undefined);
          currentDirectories += 1;
        } else {
          earlierDirectories.push(child);
        }
      } else if (held.has(child.id)) {
        inner.set(child.id, undefined);
      } else {
        ranked.push({ child, kind: kindOf(child), recency: recencyOf(child) });
      }
    }
    for (const kind of FOLD_KINDS) {
      ranked.filter(entry => entry.kind === kind).toSorted((a, b) => b.recency - a.recency).slice(0, keep).forEach(({ child }) => inner.set(child.id, collapsed));
    }
    earlierDirectories.toSorted((a, b) => recencyOf(b) - recencyOf(a)).slice(0, Math.max(0, keep - currentDirectories)).forEach(child => inner.set(child.id, undefined));
    const folded = own.filter(child => !inner.has(child.id));
    if (folded.length > 0) {
      const kinds = collapsed === undefined ? frame.history : frame.current;
      const counts = { seen: 0, read: 0, write: 0 };
      folded.flatMap(leavesOf).forEach(leaf => {
        const kind = kinds.get(leaf.id);
        if (kind !== undefined) {
          counts[kind] += 1;
        }
      });
      groups.set(node.id, { key: node.id, counts, current: collapsed !== undefined, row: { id: `${FOLD_ROW_PREFIX}${node.id}`, layer: node.layer, type: 'fold', label: '', parent: node.id } });
    }
    const kept = own.filter(child => inner.has(child.id));
    const [directories, files] = [kept.filter(child => children.has(child.id)), kept.filter(child => !children.has(child.id))];
    [...directories, ...files.toSorted(drawnOrder)].forEach(child => visit(child, inner.get(child.id)));
  };
  nodes.filter(node => node.parent === undefined || !byId.has(node.parent)).forEach(node => visit(node, folds(node) ? wholeKind(node) : undefined));
  return {
    nodes: [...ordered, ...[...groups.values()].map(group => group.row)],
    groups: new Map([...groups.values()].map(({ row, key, counts, current }) => [row.id, { key, counts, current }])),
  };
}

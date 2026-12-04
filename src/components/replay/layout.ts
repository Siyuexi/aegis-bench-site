import { Graph, layout, type EdgeLabel, type GraphLabel, type NodeLabel } from '@dagrejs/dagre';
import type { WorldEdge, WorldLayer, WorldLayerShape, WorldNode } from '../../api/types';
import type { TreeArrangement } from '../../routes/consoleReplay';

/*
 * Where a frame's nodes stand: each layer drawn by the way of its shape, the layers stacked into bands from the top.
 * Every way is deterministic, so a node keeps its place from step to step unless the world around it changes, and the
 * canvas can slide it when it does.
 */

/**
 * A node's box, as marks.module.css draws it; a label's width is exact because labels are set in the monospaced face at
 * 11px, whose every glyph is 0.6em wide.
 */
export const NODE_HEIGHT = 24;
export const MONO_ADVANCE = 6.6;

/** Room past a label's exact width, since a canvas zoomed out rounds glyphs to its pixels and a label cut by a hair would end in an ellipsis. */
export const LABEL_SLACK = 2;
export const NODE_PADDING = 8;
export const NODE_BORDER = 1;

/** A status beside a label: the gap before it, its dot and the gap after, and its word at the micro size, where a Han glyph takes a full em. */
export const STATUS_GAP = 8;
export const STATUS_DOT = 6;
export const STATUS_DOT_GAP = 4;
export const MICRO_SIZE = 12;
export const LATIN_ADVANCE = 7;

/** A parent's toggle, beside its node. */
export const TOGGLE_SIZE = 20;
export const TOGGLE_GAP = 4;

/**
 * Rows of a tree or a group, which stand close; the wider gap between a parent and what it holds, so each level of a
 * tree reads apart from the next; how a tree indents; and the gap between a layer's columns.
 */
export const ROW_PITCH = 28;
export const LEVEL_GAP = 14;
export const TREE_INDENT = 22;
export const TREE_GUIDE = 10;
export const BLOCK_GAP = 32;

/** The gaps between a graph's nodes within a rank and between ranks. */
export const GRAPH_NODE_GAP = 16;
export const GRAPH_RANK_GAP = 64;

/** A group's box: its head, which names the parent, its inner padding, its narrowest width and the gap to the next box. */
export const BOX_HEAD = 34;
export const BOX_PADDING = 12;
export const BOX_MIN_WIDTH = 240;
export const BOX_GAP = 16;

/** Where a box's members start: the level's gap below the head's node, which stands in the middle of the head. */
export const MEMBERS_TOP = (BOX_HEAD + NODE_HEIGHT) / 2 + LEVEL_GAP;

/** A band's head, which names the layer, its padding at the bottom and the canvas's margin. */
export const BAND_HEAD = 44;
export const BAND_FOOT = 24;
export const CANVAS_MARGIN = 24;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Placed extends Rect {
  node: WorldNode;
}

export interface PlacedEdge {
  edge: WorldEdge;
  d: string;
}

/** A layer's drawing, in coordinates from the layer's own origin. */
export interface Placement {
  nodes: Placed[];

  /** Parents drawn as boxes around their children */
  boxes: Placed[];

  edges: PlacedEdge[];

  /** Lines that show a tree's nesting, each keyed by what it leads to, so it can move rather than be drawn anew */
  guides: { key: string; d: string }[];

  /** For each node, the x of the empty lane to the right of the column it stands in, where a line across layers runs */
  lanes: Map<string, number>;

  height: number;
}

/** How a layer of one shape lays out its nodes within a width, given each node's width and whether it holds others in the world, though its fold may hide them. */
export type LayerLayout = (nodes: WorldNode[], edges: WorldEdge[], width: number, widthOf: (node: WorldNode) => number, holds: (node: WorldNode) => boolean) => Placement;

/** About how wide a text is at the micro size. */
export function microTextWidth(text: string): number {
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  return han * MICRO_SIZE + (text.length - han) * LATIN_ADVANCE;
}

/** The width of a node's box: its label, the status word when it has one, and the toggle when it has children. */
export function nodeWidth(label: string, status: string | undefined, toggles: boolean): number {
  const statusWidth = status === undefined ? 0 : STATUS_GAP + STATUS_DOT + STATUS_DOT_GAP + microTextWidth(status);
  return Math.ceil(2 * NODE_BORDER + 2 * NODE_PADDING + label.length * MONO_ADVANCE + LABEL_SLACK + statusWidth + (toggles ? TOGGLE_SIZE + TOGGLE_GAP : 0));
}

/** The children of each node, among the nodes given, in their order. */
export function childrenOf(nodes: WorldNode[]): Map<string, WorldNode[]> {
  const ids = new Set(nodes.map(node => node.id));
  return Map.groupBy(nodes.filter(node => node.parent !== undefined && ids.has(node.parent)), node => node.parent ?? '');
}

/** A curve from one box's right side to another's left, as edges run in a graph laid out from left to right. */
export function sideways(from: Rect, to: Rect): string {
  const [x1, y1, x2, y2] = [from.x + from.width, from.y + from.height / 2, to.x, to.y + to.height / 2];
  const bend = Math.max(Math.abs(x2 - x1) / 2, GRAPH_RANK_GAP / 2);
  return `M ${x1} ${y1} C ${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
}

/**
 * A line at right angles between two nodes in different bands, which passes no other node: out of the one's right side
 * to the empty lane beside its column, along the empty foot of its band at the edge facing the other, to the lane
 * beside the other's column, and into the other's right side.
 */
export function across(from: Placed, to: Placed, bands: Band[]): string {
  const bandOf = (entry: Placed) => {
    const band = bands.find(candidate => candidate.layer.id === entry.node.layer);
    if (!band) {
      throw new Error(`node ${entry.node.id} lies in layer ${entry.node.layer}, which no band draws`);
    }
    return band;
  };
  const laneOf = (entry: Placed, band: Band) => {
    const lane = band.placement.lanes.get(entry.node.id);
    if (lane === undefined) {
      throw new Error(`the ${band.layer.id} band gives node ${entry.node.id} no lane`);
    }
    return band.origin.x + lane;
  };
  const [fromBand, toBand] = [bandOf(from), bandOf(to)];
  const gap = (toBand.top > fromBand.top ? fromBand.top + fromBand.height : fromBand.top) - BAND_FOOT / 2;
  const [y1, y2] = [from.y + from.height / 2, to.y + to.height / 2];
  return `M ${from.x + from.width} ${y1} H ${laneOf(from, fromBand)} V ${gap} H ${laneOf(to, toBand)} V ${y2} H ${to.x + to.width}`;
}

/**
 * A curve between two boxes of a tree: from the one on the left to the one on the right when they stand in different
 * columns, or out to the right and back when they share one.
 */
export function bow(from: Rect, to: Rect): string {
  const [left, right] = from.x <= to.x ? [from, to] : [to, from];
  if (right.x > left.x + left.width) {
    return sideways(left, right);
  }
  const [x1, y1, x2, y2] = [from.x + from.width, from.y + from.height / 2, to.x + to.width, to.y + to.height / 2];
  const out = Math.max(x1, x2) + TREE_INDENT + Math.abs(y2 - y1) / 4;
  return `M ${x1} ${y1} C ${out} ${y1} ${out} ${y2} ${x2} ${y2}`;
}

/** The edges between a tree's nodes that are not a parent and its child, whose nesting the guides already show. */
function treeEdges(placed: Placed[], edges: WorldEdge[]): PlacedEdge[] {
  const byId = new Map(placed.map(entry => [entry.node.id, entry]));
  return edges.flatMap(edge => {
    const [from, to] = [byId.get(edge.from), byId.get(edge.to)];
    return from && to && from.node.id !== to.node.parent && to.node.id !== from.node.parent ? [{ edge, d: bow(from, to) }] : [];
  });
}

/**
 * A tree as `tree` prints it: every root heading a block of its descendants listed beneath it, indented by depth, the
 * blocks in one row from left to right, and the roots that hold nothing stacked in a column at the left. A tree may be
 * as deep as its world, such as directories, files, classes and their methods; the row does not wrap, so a root keeps
 * its place as the run goes on, and a wide row is the zoom's to fit. A line across layers runs in the lane right of
 * the block a node stands in.
 */
export function layoutTree(nodes: WorldNode[], edges: WorldEdge[], _width: number, widthOf: (node: WorldNode) => number): Placement {
  const children = childrenOf(nodes);
  const ids = new Set(nodes.map(node => node.id));
  const roots = nodes.filter(node => node.parent === undefined || !ids.has(node.parent));
  const placed: Placed[] = [];
  const guides: Placement['guides'] = [];
  const lanes = new Map<string, number>();
  let [x, height] = [0, 0];
  const loose = roots.filter(root => !children.has(root.id));
  if (loose.length > 0) {
    const columnWidth = Math.max(...loose.map(widthOf));
    loose.forEach((node, row) => {
      placed.push({ node, x: 0, y: ROW_PITCH * row, width: widthOf(node), height: NODE_HEIGHT });
      lanes.set(node.id, columnWidth + BLOCK_GAP / 2);
    });
    height = ROW_PITCH * (loose.length - 1) + NODE_HEIGHT;
    x = columnWidth + BLOCK_GAP;
  }
  for (const root of roots.filter(candidate => children.has(candidate.id))) {
    const block: Placed[] = [{ node: root, x, y: 0, width: widthOf(root), height: NODE_HEIGHT }];
    // Each child's guide runs down from its elder sibling's, or from its parent, so no two guides overlap.
    const descend = (parent: Placed, depth: number) => {
      let from = parent.y + NODE_HEIGHT;
      for (const child of children.get(parent.node.id) ?? []) {
        const entry = { node: child, x: x + depth * TREE_INDENT, y: ROW_PITCH * block.length, width: widthOf(child), height: NODE_HEIGHT };
        block.push(entry);
        const middle = entry.y + NODE_HEIGHT / 2;
        guides.push({ key: child.id, d: `M ${parent.x + TREE_GUIDE} ${from} V ${middle} H ${entry.x}` });
        from = middle;
        descend(entry, depth + 1);
      }
    };
    descend(block[0], 1);
    const right = Math.max(...block.map(entry => entry.x + entry.width));
    block.forEach(entry => lanes.set(entry.node.id, right + BLOCK_GAP / 2));
    placed.push(...block);
    height = Math.max(height, ROW_PITCH * (block.length - 1) + NODE_HEIGHT);
    x = right + BLOCK_GAP;
  }
  return { nodes: placed, boxes: [], edges: treeEdges(placed, edges), guides, lanes, height };
}

/**
 * A tree as a tower: the roots in one row from left to right, and under every parent, past a wider gap, the leaves it
 * holds in a column and the parents it holds in a row to the right of them, each laid out the same way, so the tree
 * grows down and to the right a level at a time. A tree may be as deep as its world, such as directories, files,
 * classes and their methods; the row does not wrap, so a root keeps its place as the run goes on, and a wide row is
 * the zoom's to fit. A line across layers runs in the lane right of the column a node stands in, which nothing below
 * the node's own row crosses.
 */
export function layoutTower(nodes: WorldNode[], edges: WorldEdge[], _width: number, widthOf: (node: WorldNode) => number, holds: (node: WorldNode) => boolean): Placement {
  const children = childrenOf(nodes);
  const ids = new Set(nodes.map(node => node.id));
  const roots = nodes.filter(node => node.parent === undefined || !ids.has(node.parent));
  const placed: Placed[] = [];
  const guides: Placement['guides'] = [];
  const lanes = new Map<string, number>();
  // Lays out a node and what it holds from its top left, and gives the right and the foot of what it took.
  const tower = (node: WorldNode, x: number, y: number): { right: number; bottom: number } => {
    const entry = { node, x, y, width: widthOf(node), height: NODE_HEIGHT };
    placed.push(entry);
    const own = children.get(node.id) ?? [];
    const [leaves, parents] = [own.filter(child => !holds(child)), own.filter(holds)];
    const [trunk, top] = [x + TREE_GUIDE, y + NODE_HEIGHT + LEVEL_GAP];
    // Each leaf's guide runs down from its elder sibling's, or from its parent, so no two guides overlap.
    let from = y + NODE_HEIGHT;
    let columnRight = x + entry.width;
    leaves.forEach((leaf, row) => {
      const child = { node: leaf, x: x + TREE_INDENT, y: top + ROW_PITCH * row, width: widthOf(leaf), height: NODE_HEIGHT };
      placed.push(child);
      const middle = child.y + NODE_HEIGHT / 2;
      guides.push({ key: leaf.id, d: `M ${trunk} ${from} V ${middle} H ${child.x}` });
      from = middle;
      columnRight = Math.max(columnRight, child.x + child.width);
    });
    leaves.forEach(leaf => lanes.set(leaf.id, columnRight + BLOCK_GAP / 2));
    let [right, bottom] = [columnRight, leaves.length > 0 ? top + ROW_PITCH * (leaves.length - 1) + NODE_HEIGHT : y + NODE_HEIGHT];
    // The parents hang from a rail halfway down the gap, past the column of leaves.
    const rail = y + NODE_HEIGHT + LEVEL_GAP / 2;
    let [at, railFrom] = [leaves.length > 0 ? columnRight + BLOCK_GAP : x + TREE_INDENT, `M ${trunk} ${leaves.length > 0 ? rail : y + NODE_HEIGHT} V ${rail}`];
    for (const parent of parents) {
      guides.push({ key: parent.id, d: `${railFrom} H ${at + TREE_GUIDE} V ${top}` });
      railFrom = `M ${at + TREE_GUIDE} ${rail}`;
      const block = tower(parent, at, top);
      [right, bottom] = [Math.max(right, block.right), Math.max(bottom, block.bottom)];
      at = block.right + BLOCK_GAP;
    }
    lanes.set(node.id, right + BLOCK_GAP / 2);
    return { right, bottom };
  };
  let [x, height] = [0, 0];
  for (const root of roots) {
    const block = tower(root, x, 0);
    height = Math.max(height, block.bottom);
    x = block.right + BLOCK_GAP;
  }
  return { nodes: placed, boxes: [], edges: treeEdges(placed, edges), guides, lanes, height };
}

/**
 * A directed graph, ranked from sources on the left to sinks on the right. A parent is a box round its children, its
 * label in the box's head; the layout makes room for each head by moving down what lies below the box's top. Edges join
 * the nodes that are not boxes.
 */
export function layoutGraph(nodes: WorldNode[], edges: WorldEdge[], _width: number, widthOf: (node: WorldNode) => number): Placement {
  const ids = new Set(nodes.map(node => node.id));
  const parents = new Set(nodes.flatMap(node => (node.parent !== undefined && ids.has(node.parent) ? [node.parent] : [])));
  const graph = new Graph<GraphLabel, NodeLabel, EdgeLabel>({ compound: parents.size > 0 });
  graph.setGraph({ rankdir: 'LR', nodesep: GRAPH_NODE_GAP, ranksep: GRAPH_RANK_GAP, marginx: 0, marginy: 0 });
  graph.setDefaultEdgeLabel(() => ({}));
  // A box's size is the layout's to find from its children.
  nodes.forEach(node => graph.setNode(node.id, parents.has(node.id) ? { width: 0, height: 0 } : { width: widthOf(node), height: NODE_HEIGHT }));
  nodes.forEach(node => node.parent !== undefined && ids.has(node.parent) && graph.setParent(node.id, node.parent));
  const inner = edges.filter(edge => ids.has(edge.from) && ids.has(edge.to) && !parents.has(edge.from) && !parents.has(edge.to));
  inner.forEach(edge => graph.setEdge(edge.from, edge.to));
  layout(graph);
  const rects = new Map(nodes.map(node => {
    const { x = 0, y = 0, width, height } = graph.node(node.id);
    return [node.id, { node, x: x - width / 2, y: y - height / 2, width, height }];
  }));
  const rect = (id: string) => {
    const entry = rects.get(id);
    if (!entry) {
      throw new Error(`the graph lost node ${id}`);
    }
    return entry;
  };
  // From the top box down, each box gets room for its head: what starts below its top moves down, and what spans its top grows.
  let height = graph.graph().height ?? 0;
  for (const box of [...parents].map(rect).toSorted((a, b) => a.y - b.y)) {
    const inside = nodes.filter(node => node.parent === box.node.id).map(node => rect(node.id).y);
    const room = BOX_HEAD + BOX_PADDING / 2 - (Math.min(...inside) - box.y);
    if (room > 0) {
      const line = box.y + 1;
      rects.forEach(entry => {
        if (entry.y > line) {
          entry.y += room;
        } else if (entry.y + entry.height > line) {
          entry.height += room;
        }
      });
      height += room;
    }
    box.width = Math.max(box.width, widthOf(box.node) + 2 * BOX_PADDING);
  }
  const placed = nodes.filter(node => !parents.has(node.id)).map(node => rect(node.id));
  const boxes = [...parents].map(rect);
  // Between two ranks lies an empty lane; a box's children share the lane beside the box.
  const lanes = new Map(nodes.map(node => {
    const box = node.parent !== undefined && parents.has(node.parent) ? rect(node.parent) : rect(node.id);
    return [node.id, box.x + box.width + GRAPH_RANK_GAP / 2];
  }));
  return { nodes: placed, boxes, edges: inner.map(edge => ({ edge, d: sideways(rect(edge.from), rect(edge.to)) })), guides: [], lanes, height };
}

/**
 * Groups: the nodes in no box stacked in a column at the left, then every parent a box with its children listed inside,
 * the boxes in one row from left to right. The row does not wrap, so a box keeps its place as the run goes on.
 */
export function layoutGroups(nodes: WorldNode[], edges: WorldEdge[], _width: number, widthOf: (node: WorldNode) => number): Placement {
  const children = childrenOf(nodes);
  const ids = new Set(nodes.map(node => node.id));
  const tops = nodes.filter(node => node.parent === undefined || !ids.has(node.parent));
  const placed: Placed[] = [];
  const boxes: Placed[] = [];
  const lanes = new Map<string, number>();
  let [x, height] = [0, 0];
  const loose = tops.filter(node => !children.has(node.id));
  if (loose.length > 0) {
    const columnWidth = Math.max(...loose.map(widthOf));
    loose.forEach((node, row) => {
      placed.push({ node, x: 0, y: ROW_PITCH * row, width: widthOf(node), height: NODE_HEIGHT });
      lanes.set(node.id, columnWidth + BOX_GAP / 2);
    });
    height = ROW_PITCH * (loose.length - 1) + NODE_HEIGHT;
    x = columnWidth + BOX_GAP;
  }
  for (const parent of tops.filter(node => children.has(node.id))) {
    const members = children.get(parent.id) ?? [];
    const boxWidth = Math.max(BOX_MIN_WIDTH, widthOf(parent), ...members.map(member => widthOf(member) + 2 * BOX_PADDING));
    const boxHeight = MEMBERS_TOP + ROW_PITCH * members.length + BOX_PADDING / 2;
    boxes.push({ node: parent, x, y: 0, width: boxWidth, height: boxHeight });
    members.forEach((member, row) => placed.push({ node: member, x: x + BOX_PADDING, y: MEMBERS_TOP + ROW_PITCH * row, width: widthOf(member), height: NODE_HEIGHT }));
    [parent, ...members].forEach(node => lanes.set(node.id, x + boxWidth + BOX_GAP / 2));
    height = Math.max(height, boxHeight);
    x += boxWidth + BOX_GAP;
  }
  const byId = new Map([...placed, ...boxes].map(entry => [entry.node.id, entry]));
  const inner = edges.flatMap(edge => {
    const [from, to] = [byId.get(edge.from), byId.get(edge.to)];
    return from && to && !children.has(edge.from) && !children.has(edge.to) ? [{ edge, d: sideways(from, to) }] : [];
  });
  return { nodes: placed, boxes, edges: inner, guides: [], lanes, height };
}

/** The way each shape lays out a layer; a benchmark names its layers' shapes, and a new shape needs one more entry here. A tree is laid out as the reader arranges it. */
export const LAYER_LAYOUTS: Record<Exclude<WorldLayerShape, 'tree'>, LayerLayout> = {
  graph: layoutGraph,
  groups: layoutGroups,
};
export const TREE_LAYOUTS: Record<TreeArrangement, LayerLayout> = {
  tree: layoutTree,
  tower: layoutTower,
};

/** A layer's band: where it starts down the canvas, how tall it is, and its drawing, whose origin is the band's top left inside its head. */
export interface Band {
  layer: WorldLayer;
  top: number;
  height: number;
  origin: { x: number; y: number };
  placement: Placement;
}

/** The layers' bands down the canvas, each laid out by its shape within the canvas's width, a tree as arranged, and the canvas's whole size. */
export function layoutBands(layers: WorldLayer[], nodes: WorldNode[], edges: WorldEdge[], width: number, widthOf: (node: WorldNode) => number, holds: (node: WorldNode) => boolean, arrangement: TreeArrangement): { bands: Band[]; width: number; height: number } {
  let top = 0;
  let widest = width;
  const bands = layers.map(layer => {
    const own = nodes.filter(node => node.layer === layer.id);
    const ids = new Set(own.map(node => node.id));
    const layout = layer.shape === 'tree' ? TREE_LAYOUTS[arrangement] : LAYER_LAYOUTS[layer.shape];
    // A layer with nothing to draw, such as one the run never touched in a footprint, is an empty band; dagre would size it as -Infinity.
    const placement = own.length === 0
      ? { nodes: [], boxes: [], edges: [], guides: [], lanes: new Map<string, number>(), height: 0 }
      : layout(own, edges.filter(edge => ids.has(edge.from) && ids.has(edge.to)), width - 2 * CANVAS_MARGIN, widthOf, holds);
    const band = { layer, top, height: BAND_HEAD + placement.height + BAND_FOOT, origin: { x: CANVAS_MARGIN, y: top + BAND_HEAD }, placement };
    widest = Math.max(widest, ...[...placement.nodes, ...placement.boxes].map(entry => 2 * CANVAS_MARGIN + entry.x + entry.width));
    top += band.height;
    return band;
  });
  return { bands, width: widest, height: top };
}

/** A line inside a band, a tree's guide or an edge, where the canvas draws it: its band's origin and its own path. */
export interface BandLine {
  key: string;
  d: string;
  x: number;
  y: number;
  kind: 'guide' | 'edge';
}

/** A line's identity from frame to frame: what it joins and the path it takes, so a line whose path changes goes and comes anew. */
export function pathKey(line: { key: string; d: string }): string {
  return `${line.key} ${line.d}`;
}

/** Every line the bands draw, keyed by its band and what it joins, so a frame can tell the lines that stay from those that go. */
export function bandLines(drawing: { bands: Band[] }): BandLine[] {
  return drawing.bands.flatMap(({ layer, origin, placement }) => [
    ...placement.guides.map(guide => ({ key: `${layer.id} guide ${guide.key}`, d: guide.d, ...origin, kind: 'guide' as const })),
    ...placement.edges.map(({ edge, d }) => ({ key: `${layer.id} edge ${edge.from} ${edge.to} ${edge.type}`, d, ...origin, kind: 'edge' as const })),
  ]);
}

/** Every node's box as the canvas draws it, in the canvas's coordinates; a group's parent is drawn as the head of its box. */
export function drawnNodes(bands: Band[]): Placed[] {
  return bands.flatMap(({ origin, placement }) => [
    ...placement.boxes.map(entry => ({
      node: entry.node, x: origin.x + entry.x + BOX_PADDING, y: origin.y + entry.y + (BOX_HEAD - NODE_HEIGHT) / 2, width: entry.width - 2 * BOX_PADDING, height: NODE_HEIGHT,
    })),
    ...placement.nodes.map(entry => ({ ...entry, x: origin.x + entry.x, y: origin.y + entry.y })),
  ]);
}

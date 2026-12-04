import { generatePath } from 'react-router-dom';
import { touchKindValues } from '../api/schema';
import type { TouchKind } from '../api/types';
import { pathWithSearch } from './address';
import { LIST_SEPARATOR } from './comparison';
import { CONSOLE_ROUTES } from './console';

/** The ways a replay draws its world: only what the run has touched and what holds it, or every node. */
export const REPLAY_VIEWS = ['footprint', 'global'] as const;
export type ReplayViewMode = (typeof REPLAY_VIEWS)[number];

/**
 * The view a replay opens in, which its address leaves unsaid: the footprint, since a task's whole world can be large
 * and a reader looks first at what the run touched.
 */
export const DEFAULT_REPLAY_VIEW: ReplayViewMode = 'footprint';

/**
 * The ways a tree layer is arranged: as `tree` prints it, each directory's contents indented beneath it, or as a tower,
 * each directory's subdirectories in a row to the right of its files. The address leaves the tree unsaid.
 */
export const TREE_ARRANGEMENTS = ['tree', 'tower'] as const;
export type TreeArrangement = (typeof TREE_ARRANGEMENTS)[number];
export const DEFAULT_TREE_ARRANGEMENT: TreeArrangement = 'tree';

/**
 * The legend's cells a footprint node falls in: how the current step touched it, or else how the run touched it in
 * earlier steps. The reader turns cells off to stop tracking their nodes; the address names the cells turned off.
 */
export const TRACK_STEPS = ['earlier', 'current'] as const;
export type TrackStep = (typeof TRACK_STEPS)[number];
export type TrackCell = `${TrackStep}.${TouchKind}`;
export const TRACK_CELLS: TrackCell[] = TRACK_STEPS.flatMap(at => touchKindValues.map(kind => `${at}.${kind}` as const));

/**
 * How the side panel shows a node's data: as the agent saw it at a step, or whole. The address leaves it unsaid while
 * the panel shows what the agent saw, or the whole when the agent never saw any of the node's data.
 */
export const PANEL_SCOPES = ['seen', 'whole'] as const;
export type PanelScope = (typeof PANEL_SCOPES)[number];

/**
 * A replay's state in its address: the step it shows, the view, how its trees are arranged, the layers the reader hid,
 * the legend's cells the footprint no longer tracks, the nodes the reader folded, the footprint's fold groups the
 * reader opened, and the node open in the side panel. A replay without a step shows the trajectory's first.
 */
export interface ReplayView {
  step?: number;
  view: ReplayViewMode;
  arrangement: TreeArrangement;
  hidden: string[];

  /** The legend's cells whose nodes the footprint no longer tracks */
  untracked: TrackCell[];
  folded: string[];
  opened: string[];
  node?: string;
  scope?: PanelScope;
}

/** A replay's state from its address; a step, a view or an arrangement outside its set fails the page rather than showing something else. */
export function parseReplayView(params: URLSearchParams): ReplayView {
  const step = params.get('step') ?? undefined;
  const view = params.get('view') ?? DEFAULT_REPLAY_VIEW;
  if (step !== undefined && !Number.isInteger(Number(step))) {
    throw new Error(`no step ${step}`);
  }
  if (!REPLAY_VIEWS.includes(view as ReplayViewMode)) {
    throw new Error(`a replay has no view ${view}`);
  }
  const arrangement = params.get('layout') ?? DEFAULT_TREE_ARRANGEMENT;
  if (!TREE_ARRANGEMENTS.includes(arrangement as TreeArrangement)) {
    throw new Error(`a replay has no layout ${arrangement}`);
  }
  const scope = params.get('scope') ?? undefined;
  if (scope !== undefined && !PANEL_SCOPES.includes(scope as PanelScope)) {
    throw new Error(`a replay's panel has no scope ${scope}`);
  }
  const untracked = params.get('untrack')?.split(LIST_SEPARATOR) ?? [];
  const unknown = untracked.find(cell => !TRACK_CELLS.includes(cell as TrackCell));
  if (unknown !== undefined) {
    throw new Error(`a replay's legend has no cell ${unknown}`);
  }
  return {
    step: step === undefined ? undefined : Number(step), view: view as ReplayViewMode, arrangement: arrangement as TreeArrangement,
    hidden: params.get('hide')?.split(LIST_SEPARATOR) ?? [], untracked: untracked as TrackCell[], folded: params.get('fold')?.split(LIST_SEPARATOR) ?? [],
    opened: params.get('open')?.split(LIST_SEPARATOR) ?? [], node: params.get('node') ?? undefined,
    scope: scope as PanelScope | undefined,
  };
}

/** Address parameters for a replay's state, leaving out what is unset or the default. */
export function replaySearch(view: Partial<ReplayView>): URLSearchParams {
  const params = new URLSearchParams();
  if (view.step !== undefined) {
    params.set('step', String(view.step));
  }
  if (view.view !== undefined && view.view !== DEFAULT_REPLAY_VIEW) {
    params.set('view', view.view);
  }
  if (view.arrangement !== undefined && view.arrangement !== DEFAULT_TREE_ARRANGEMENT) {
    params.set('layout', view.arrangement);
  }
  if (view.hidden?.length) {
    params.set('hide', view.hidden.join(LIST_SEPARATOR));
  }
  if (view.untracked?.length) {
    params.set('untrack', view.untracked.join(LIST_SEPARATOR));
  }
  if (view.folded?.length) {
    params.set('fold', view.folded.join(LIST_SEPARATOR));
  }
  if (view.opened?.length) {
    params.set('open', view.opened.join(LIST_SEPARATOR));
  }
  if (view.node !== undefined) {
    params.set('node', view.node);
  }
  if (view.scope !== undefined) {
    params.set('scope', view.scope);
  }
  return params;
}

/** A run's replay in the console, in the state given. */
export function consoleRunReplayPath(benchmarkId: string, runId: string, view: Partial<ReplayView> = {}): string {
  return pathWithSearch(generatePath(CONSOLE_ROUTES.replay, { benchmarkId, runId }), replaySearch(view));
}

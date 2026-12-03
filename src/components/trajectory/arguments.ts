import type { BundledLanguage } from 'shiki/langs';

/*
 * How a tool call's arguments are drawn: a flat table of what a framework's tool takes and how each argument reads,
 * as source in a language or as a path. A row the table does not name shows as plain text, so a framework's tool that
 * ships later costs nothing until its arguments are worth colouring.
 */

/** An argument drawn as source: in a language the row names, or in the language of the file the call names. */
export type ArgumentSource = BundledLanguage | 'fromFile';

export type ArgumentRender = { kind: 'source'; language: ArgumentSource } | { kind: 'path' };

/** One row: under the framework (the trajectory's `agent.name`), the tool's argument reads as given. */
export interface ArgumentRow {
  agent: string;
  tool: string;
  field: string;
  render: ArgumentRender;
}

/** Arguments that name a file a reader can place. */
const PATH_ARGUMENTS = ['file_path', 'path'];

const source = (language: ArgumentSource): ArgumentRender => ({ kind: 'source', language });

/**
 * The frameworks whose tools the site knows, each call's arguments read as the tool takes them: Codex runs its shell
 * through a JavaScript program, Claude Code and WorkBuddy take a command and a file's text whole.
 */
export const ARGUMENT_ROWS: ArgumentRow[] = [
  { agent: 'codex', tool: 'exec', field: 'input', render: source('javascript') },
  ...['claude-code', 'WorkBuddy'].flatMap(agent => [
    { agent, tool: 'Bash', field: 'command', render: source('shellscript') },
    { agent, tool: 'Write', field: 'content', render: source('fromFile') },
    { agent, tool: 'Edit', field: 'old_string', render: source('fromFile') },
    { agent, tool: 'Edit', field: 'new_string', render: source('fromFile') },
    ...PATH_ARGUMENTS.map(field => ({ agent, tool: '*', field, render: { kind: 'path' as const } })),
  ]),
];

/** The path a call names, which the text of its other arguments is written in. */
export function fileOf(call: { arguments: object }): string | undefined {
  const named = Object.entries(call.arguments).find(([name, value]) => PATH_ARGUMENTS.includes(name) && typeof value === 'string');
  return named?.[1] as string | undefined;
}

/** How the call's argument is drawn: the row that names its framework, tool and field, or none for plain text. */
export function argumentRenderOf(call: { function_name: string; arguments: object }, agent: string | undefined, field: string): ArgumentRender | undefined {
  return ARGUMENT_ROWS.find(row => row.agent === agent && (row.tool === '*' || row.tool === call.function_name) && row.field === field)?.render;
}

import { MAX_FILE_TEXT_LENGTH } from '../api/constraints';
import type { FileTag, FileTagKindRecord, Locale, TaskEntry, TaskFile, TaskFileRecord, TaskRecord, WithheldReason } from '../api/types';
import { benchmarkOf } from './benchmarks';
import { readTaskFile } from './records';
import { tableShapeOf } from './tables';

/*
 * Each task's Harbor directory. The reference solution and the reference answers are part of it: the public site
 * withholds them, the console shows them whole. A benchmark tags files as its tasks declare, and a file it reads as a
 * table is described by its table rather than served as text.
 */

/** Why everything under a directory is withheld, when every file there is withheld for the same reason. */
export function withheldUnder(files: TaskFileRecord[], directory: string): WithheldReason | undefined {
  const reasons = new Set(files.filter(file => file.path.startsWith(`${directory}/`)).map(file => file.withheld));
  const [reason] = reasons;
  return reasons.size === 1 ? reason : undefined;
}

/** The kind of tag a task's tag is of, as its benchmark declares it. */
export function tagKindOf(benchmarkId: string, task: TaskRecord, kind: string): FileTagKindRecord {
  const declared = benchmarkOf(benchmarkId).record.fileTagKinds?.find(candidate => candidate.id === kind);
  if (!declared) {
    throw new Error(`${task.id} tags its files with kind ${kind}, which ${benchmarkId} does not declare`);
  }
  return declared;
}

/** The tags that hold for a file: those naming it or a directory that holds it. */
export function fileTagsOf(benchmarkId: string, task: TaskRecord, path: string, locale: Locale): FileTag[] {
  return (task.fileTags ?? []).filter(tag => tag.paths.some(named => path === named || path.startsWith(`${named}/`))).map(tag => {
    const kind = tagKindOf(benchmarkId, task, tag.kind);
    return { name: kind.name[locale], label: tag.label, about: tag.about, tone: kind.tone, partial: false };
  });
}

/**
 * The tags the tree shows on an entry: those naming the entry itself, since what a tagged directory holds shares its
 * tag, and on a directory that holds tagged entries, one partial tag of each kind, which lists them.
 */
export function entryTagsOf(benchmarkId: string, task: TaskRecord, path: string, locale: Locale): FileTag[] {
  const tags = task.fileTags ?? [];
  const own = tags.filter(tag => tag.paths.includes(path)).map(tag => {
    const kind = tagKindOf(benchmarkId, task, tag.kind);
    return { name: kind.name[locale], label: tag.label, about: tag.about, tone: kind.tone, partial: false };
  });
  const held = Map.groupBy(tags.filter(tag => !tag.paths.includes(path) && tag.paths.some(named => named.startsWith(`${path}/`))), tag => tag.kind);
  const partial = [...held].map(([kindId, kindTags]) => {
    const kind = tagKindOf(benchmarkId, task, kindId);
    const labels = kindTags.map(tag => tag.label);
    return { name: kind.name[locale], label: labels.join(', '), about: labels.join('\n'), tone: kind.tone, partial: true };
  });
  return [...own, ...partial];
}

/** A directory's entries with their tags, directories first and each group by name, or nothing when the task has no such directory. */
export function directoryEntriesOf(files: TaskFileRecord[], directory: string, tagsOf: (path: string) => FileTag[]): TaskEntry[] | undefined {
  const prefix = directory === '' ? '' : `${directory}/`;
  const inside = files.filter(file => file.path.startsWith(prefix));
  if (inside.length === 0) {
    return undefined;
  }
  const entries = new Map<string, TaskEntry>();
  for (const file of inside) {
    const [name, ...rest] = file.path.slice(prefix.length).split('/');
    const path = `${prefix}${name}`;
    const tags = tagsOf(path);
    entries.set(path, rest.length > 0
      ? { path, kind: 'directory', withheld: withheldUnder(files, path), tags }
      : file.withheld ? { path, kind: 'file', withheld: file.withheld, tags } : { path, kind: 'file', size: file.size, tags });
  }
  return [...entries.values()].sort((a, b) => (a.kind === b.kind ? a.path.localeCompare(b.path) : a.kind === 'directory' ? -1 : 1));
}

/** A task's file as the API serves it: its text cut where it passes the limit, or its table. */
export async function taskFileOf(benchmarkId: string, task: TaskRecord, file: TaskFileRecord, locale: Locale): Promise<TaskFile> {
  const { record } = benchmarkOf(benchmarkId);
  const described = { path: file.path, tags: fileTagsOf(benchmarkId, task, file.path, locale) };
  if (file.table) {
    return { ...described, size: file.size, truncated: false, table: await tableShapeOf(record, file.path, file.table) };
  }
  const text = await readTaskFile(record, task.id, file);
  const bytes = new TextEncoder().encode(text);
  const truncated = bytes.length > MAX_FILE_TEXT_LENGTH;
  return { ...described, size: bytes.length, text: truncated ? new TextDecoder().decode(bytes.slice(0, MAX_FILE_TEXT_LENGTH)) : text, truncated };
}

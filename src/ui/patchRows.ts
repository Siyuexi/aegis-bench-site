/*
 * The rows of a unified diff as a reader of a code review sees them. The rows are read line by line from each line's
 * mark rather than from the hunks' counts: recorded patches are often cut or edited, so their counts disagree with
 * their lines (jsdiff's parser rejects them), and a reader still needs to see what they hold.
 */

export type PatchRow =
  | { kind: 'header'; text: string }
  | { kind: 'hunk'; text: string }
  | { kind: 'add' | 'remove' | 'context'; text: string; oldLine?: number; newLine?: number }
  | { kind: 'note'; text: string };

/** One file's part of a patch: the path its headers name, or none for a patch of hunks alone, and its rows. */
export interface PatchFile {
  path?: string;
  rows: PatchRow[];
}

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/** Lines a Git patch writes about a file before its hunks. */
const FILE_HEADER = /^(diff --git |index |new file mode |deleted file mode |old mode |new mode |similarity index |rename (from|to) |copy (from|to) |Binary files )/;

/** The path a +++ or --- line names, without Git's a/ or b/; /dev/null names none. */
const HEADER_PATH = /^(?:\+\+\+|---) (?:[ab]\/)?([^\t]+)/;

/** A patch's files in order, each with its rows; a new file starts at a diff --git line, or at a --- line followed by +++. */
export function patchFilesOf(text: string): PatchFile[] {
  const lines = text.split('\n');
  if (text.endsWith('\n')) {
    lines.pop();
  }
  const files: PatchFile[] = [];
  let file: PatchFile | undefined;
  let oldLine = 0;
  let newLine = 0;
  let inHunk = false;
  lines.forEach((line, index) => {
    const startsHeader = line.startsWith('diff --git ') || (line.startsWith('--- ') && lines[index + 1]?.startsWith('+++ '));
    if (file === undefined || (startsHeader && file.rows.some(row => row.kind === 'hunk'))) {
      file = { rows: [] };
      files.push(file);
      inHunk = false;
    }
    const hunk = HUNK.exec(line);
    const named = HEADER_PATH.exec(line);
    if (hunk) {
      [oldLine, newLine] = [Number(hunk[1]), Number(hunk[2])];
      inHunk = true;
      file.rows.push({ kind: 'hunk', text: line });
    } else if (!inHunk && (FILE_HEADER.test(line) || named)) {
      if (named && named[1] !== '/dev/null') {
        file.path = named[1];
      }
      file.rows.push({ kind: 'header', text: line });
    } else if (line.startsWith('+')) {
      file.rows.push({ kind: 'add', text: line.slice(1), newLine: newLine++ });
    } else if (line.startsWith('-')) {
      file.rows.push({ kind: 'remove', text: line.slice(1), oldLine: oldLine++ });
    } else if (line.startsWith('\\')) {
      file.rows.push({ kind: 'note', text: line });
    } else {
      file.rows.push({ kind: 'context', text: line.slice(1), oldLine: oldLine++, newLine: newLine++ });
    }
  });
  return files;
}

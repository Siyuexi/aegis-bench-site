import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { GLOSSARY } from '../src/i18n/glossary.ts';

/*
 * Fails when text added or changed since a commit calls a concept by a word it has drifted to, so that every page keeps
 * the one word the glossary gives it. Only new and changed lines are read: text already published is left as it is,
 * and a word the glossary rejects later does not fail text written before. `--all` reads every line instead.
 *
 *   node scripts/check-terms.ts <commit>
 *   node scripts/check-terms.ts --all
 */

/** Where the site's text lives: the interface's catalogues and the articles. */
const TEXT_PATHS = ['src/i18n/*.ts', 'content/**/*.md', 'content/**/*.mdx'];
const NOT_TEXT = new Set(['src/i18n/glossary.ts']);

/** A commit before any other, which a push that creates the branch reports as its base. */
const NO_COMMIT = /^0+$/;

interface Line { path: string; number: number; text: string }

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function everyLine(): Line[] {
  return git('ls-files', '--', ...TEXT_PATHS).split('\n').filter(path => path && !NOT_TEXT.has(path))
    .flatMap(path => readFileSync(path, 'utf8').split('\n').map((text, index) => ({ path, number: index + 1, text })));
}

/** The lines a diff from the base adds, with their numbers in the file as it is now. */
function linesSince(base: string): Line[] {
  const lines: Line[] = [];
  let path = '';
  let number = 0;
  for (const text of git('diff', '--unified=0', '--no-color', base, '--', ...TEXT_PATHS).split('\n')) {
    const file = /^\+\+\+ b\/(.+)$/.exec(text);
    const hunk = /^@@ -\S+ \+(\d+)/.exec(text);
    if (file) {
      path = file[1];
    } else if (hunk) {
      number = Number(hunk[1]);
    } else if (text.startsWith('+') && !NOT_TEXT.has(path)) {
      lines.push({ path, number, text: text.slice(1) });
      number += 1;
    }
  }
  return lines;
}

const [base] = process.argv.slice(2);
if (base === undefined) {
  throw new Error('name the commit to compare with, or --all to read every line');
}
const lines = base === '--all' || NO_COMMIT.test(base) ? everyLine() : linesSince(base);

// A line is read as text: the quoted strings of a catalogue, or the line itself in an article; a placeholder reads as {{}}.
const textsOf = (line: Line) => (line.path.endsWith('.ts') ? [...line.text.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(match => match[1]) : [line.text])
  .map(text => text.replaceAll(/\{\{[^}]*\}\}/g, '{{}}'));
const found = lines.flatMap(line => textsOf(line).flatMap(text => Object.entries(GLOSSARY).flatMap(([concept, term]) =>
  [...term.drift.zh.map(word => ({ word, use: term.zh })), ...term.drift.en.map(word => ({ word, use: term.en }))]
    .filter(({ word }) => word.test(text))
    .map(({ word, use }) => `${line.path}:${line.number}  ${JSON.stringify(text)} calls ${concept} ${word}; the glossary's word is 「${use}」`))));
for (const message of found) {
  console.log(message);
}
if (found.length > 0) {
  console.log('Each concept has one word on every page; use the word src/i18n/glossary.ts gives it.');
  process.exit(1);
}
console.log(`${lines.length} lines of text use the glossary's words.`);

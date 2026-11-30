import { CodeView } from './code';
import { languageOf } from './highlight';
import { PatchView } from './patch';

/** A file's text as its kind reads best: a patch as a diff, any other file as numbered source in its language. */
export function SourceFile({ path, text }: { path: string; text: string }) {
  const language = languageOf(path);
  return language === 'diff' ? <PatchView text={text} /> : <CodeView text={text} language={language} />;
}

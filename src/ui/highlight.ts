import { useEffect, useState } from 'react';
import { createCssVariablesTheme, createHighlighterCore, type HighlighterCore, type ThemedToken } from 'shiki/core';
import { createOnigurumaEngine } from 'shiki/engine/oniguruma';
import { bundledLanguages, bundledLanguagesInfo, type BundledLanguage } from 'shiki/langs';

/*
 * Source coloured as a developer reads it, by the grammar of the file's language, never typeset: a Markdown file shows
 * its marks, not bold or italic text. Grammars load when a language is first shown, so a page without code loads none.
 */

/** Files whose language their whole name gives, not an extension. */
const LANGUAGE_BY_NAME: Record<string, BundledLanguage> = { Dockerfile: 'docker', Makefile: 'make' };

/** Every name and alias the grammars answer to, as a file extension would give it, and the extensions they do not name. */
const LANGUAGE_BY_EXTENSION = new Map<string, BundledLanguage>([
  ...bundledLanguagesInfo.flatMap(info => [info.id, ...(info.aliases ?? [])].map(name => [name, info.id as BundledLanguage] as const)),
  ['patch', 'diff'],
]);

/** The language a file's name gives it, or none for a name no grammar knows, which shows as plain text. */
export function languageOf(path: string): BundledLanguage | undefined {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return LANGUAGE_BY_NAME[name] ?? (dot > 0 ? LANGUAGE_BY_EXTENSION.get(name.slice(dot + 1).toLowerCase()) : undefined);
}

/** The lines of a text; the newline that ends the last one starts no line of its own. */
export function linesOf(text: string): string[] {
  const lines = text.split('\n');
  return text.endsWith('\n') ? lines.slice(0, -1) : lines;
}

/** Colours are the --shiki-* properties, which code.module.css points at the site's syntax tokens; no style is italic. */
const THEME_NAME = 'aegis';
const THEME = createCssVariablesTheme({ name: THEME_NAME, fontStyle: false });

let highlighter: Promise<HighlighterCore> | undefined;

/**
 * A text's lines split into coloured tokens once its language's grammar has loaded; until then, and for a text with no
 * language, none, and the text shows plain. A grammar that fails to load fails the view.
 */
export function useHighlightedLines(text: string, language: BundledLanguage | undefined): ThemedToken[][] | undefined {
  const [highlighted, setHighlighted] = useState<{ text: string; language: BundledLanguage; lines: ThemedToken[][] }>();
  useEffect(() => {
    if (language === undefined) {
      return;
    }
    let current = true;
    highlighter ??= createHighlighterCore({ themes: [THEME], langs: [], engine: createOnigurumaEngine(import('shiki/wasm')) });
    void highlighter
      .then(async loaded => {
        await loaded.loadLanguage(bundledLanguages[language]);
        if (current) {
          setHighlighted({ text, language, lines: loaded.codeToTokensBase(text, { lang: language, theme: THEME_NAME }) });
        }
      })
      .catch((error: unknown) => setHighlighted(() => {
        throw error;
      }));
    return () => {
      current = false;
    };
  }, [text, language]);
  return highlighted?.text === text && highlighted.language === language ? highlighted.lines : undefined;
}

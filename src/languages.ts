import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { License } from './catalog.ts';
import type { Card } from './glossary.ts';
import {
    toIndexBook,
    type BookFile,
    type IndexLanguageBook,
    type LanguageBookFile,
} from './output.ts';

/** A language course whose chapters are word lists, as stored in languages/. */
export type LanguageBook = {
    slug: string;
    title: string;
    /** The title to credit, when it's longer than the one we show. */
    fullTitle: string;
    publisher: string;
    authors: string[];
    subject: string;
    license: License;
    url: string;
    termLanguage: string;
    definitionLanguage: string;
    changes: string;
    chapters: {
        number: number;
        label: string;
        title: string;
        skipped: number;
        cards: Card[];
    }[];
};

const FOLDER = 'languages';

export const readLanguageBooks = async (): Promise<LanguageBook[]> =>
    Promise.all(
        (await readdir(FOLDER))
            .filter((name) => name.endsWith('.json'))
            .sort()
            .map((name) => Bun.file(join(FOLDER, name)).json())
    );

export const languageBookPath = (slug: string) => join(FOLDER, `${slug}.json`);

export const toLanguageBookFile = ({
    fullTitle,
    chapters,
    changes,
    ...header
}: LanguageBook): LanguageBookFile => ({
    ...header,
    attribution: `${fullTitle} by ${header.authors.join(', ')}, ${header.publisher}, ${header.license.name}. Read it for free at ${header.url}`,
    changes,
    chapters,
});

export const toIndexLanguageBook = (
    file: LanguageBookFile
): IndexLanguageBook => ({
    ...toIndexBook(
        file satisfies BookFile,
        file.chapters.reduce((sum, { skipped }) => sum + skipped, 0)
    ),
    publisher: file.publisher,
    termLanguage: file.termLanguage,
    definitionLanguage: file.definitionLanguage,
});

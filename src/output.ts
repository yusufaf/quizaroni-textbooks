import type { CatalogBook, License } from './catalog.ts';
import type { Card, Chapter } from './glossary.ts';

/** v1 stays plain text, for versions of the app that can't show math. */
export const FEEDS = ['v1', 'v2'] as const;
export type Feed = (typeof FEEDS)[number];

type BookHeader = {
    slug: string;
    title: string;
    authors: string[];
    subject: string;
    license: License;
    url: string;
};
export type IndexBook = BookHeader & {
    chapters: number;
    cards: number;
    skipped: number;
};
/** What a set made from the book needs to know: BCP 47 tags. */
type Languages = { termLanguage: string; definitionLanguage: string };
export type IndexLanguageBook = IndexBook & Languages & { publisher: string };
export type Index = {
    publisher: string;
    books: IndexBook[];
    /** Apart from `books`, whose readers expect OpenStax. */
    languageBooks: IndexLanguageBook[];
    /** Live books without a glossary this build can use. */
    unavailable: string[];
};
export type BookFile = BookHeader & {
    attribution: string;
    changes: string;
    chapters: {
        number: number;
        title: string;
        skipped: number;
        cards: Card[];
    }[];
};

export type LanguageBookFile = Omit<BookFile, 'chapters'> &
    Languages & {
        publisher: string;
        /** `label` is the book's own name for the lesson, such as 01AB. */
        chapters: (BookFile['chapters'][number] & { label?: string })[];
    };

const CHANGES: Record<Feed, string> = {
    v1: 'Key terms and definitions only, taken out of the book and turned into plain text. Simple equations are written on one line. Entries with images, or with equations or formatting that plain text can\'t show, are left out.',
    v2: 'Key terms and definitions only, taken out of the book and turned into plain text. Simple equations are written on one line, and others in LaTeX. Entries with images, or with formatting that plain text can\'t show, are left out.',
};

export const toBookFile = (
    book: CatalogBook,
    chapters: Chapter[],
    feed: Feed
): BookFile => {
    const { uuid: _, ...header } = book;
    return {
        ...header,
        attribution: `${book.title} by ${book.authors.join(', ')}, OpenStax, ${book.license.name}. Access for free at ${book.url}`,
        changes: CHANGES[feed],
        chapters: chapters
            .map(({ number, title, [feed]: glossary }) => ({
                number,
                title,
                skipped: glossary.skipped,
                cards: glossary.cards,
            }))
            .filter(({ cards }) => cards.length > 0),
    };
};

export const toIndexBook = (book: BookFile, skipped: number): IndexBook => ({
    slug: book.slug,
    title: book.title,
    authors: book.authors,
    subject: book.subject,
    license: book.license,
    url: book.url,
    chapters: book.chapters.length,
    cards: book.chapters.reduce((sum, { cards }) => sum + cards.length, 0),
    skipped,
});

export const toJson = (value: unknown): string =>
    `${JSON.stringify(value, null, 1)}\n`;

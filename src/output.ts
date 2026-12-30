import type { CatalogBook, License } from './catalog.ts';
import type { Card, Chapter } from './glossary.ts';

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
export type Index = {
    publisher: string;
    books: IndexBook[];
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

const CHANGES =
    'Key terms and definitions only, taken out of the book and turned into plain text. Simple equations are written on one line. Entries with images, or with equations or formatting that plain text can\'t show, are left out.';

export const toBookFile = (book: CatalogBook, chapters: Chapter[]): BookFile => {
    const { uuid: _, ...header } = book;
    return {
        ...header,
        attribution: `${book.title} by ${book.authors.join(', ')}, OpenStax, ${book.license.name}. Access for free at ${book.url}`,
        changes: CHANGES,
        chapters: chapters
            .filter(({ cards }) => cards.length > 0)
            .map(({ number, title, skipped, cards }) => ({
                number,
                title,
                skipped,
                cards,
            })),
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

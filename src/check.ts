import type { BookFile, Index } from './output.ts';
import { toJson } from './output.ts';

const MAX_FILE_BYTES = 1024 * 1024;
const MAX_CARD_LOSS = 0.2;
// The same addresses the app accepts in a credit.
const BOOK_URLS = [
    /^https:\/\/openstax\.org\/books\/[a-z0-9-]+\/pages\/[a-z0-9-]+$/,
    /^https:\/\/en\.wikivoyage\.org\/wiki\/[A-Za-z_-]+_phrasebook$/,
    /^https:\/\/pressbooks\.uiowa\.edu\/[a-z0-9-]+\/$/,
];
const SLUG = /^[a-z0-9-]+$/;

/** Problems that would break the app, whatever the previous build held. */
export const findErrors = (books: BookFile[]): string[] => {
    const errors: string[] = [];
    const slugs = new Set<string>();
    for (const book of books) {
        const report = (problem: string) =>
            errors.push(`${book.slug || book.title}: ${problem}`);
        if (!SLUG.test(book.slug)) report('bad slug');
        if (slugs.has(book.slug)) report('slug used twice');
        slugs.add(book.slug);
        if (!BOOK_URLS.some((pattern) => pattern.test(book.url))) {
            report(`bad link ${book.url}`);
        }
        const bytes = Buffer.byteLength(toJson(book));
        if (bytes > MAX_FILE_BYTES) report(`file is ${bytes} bytes`);
        const numbers = book.chapters.map(({ number }) => number);
        if (new Set(numbers).size !== numbers.length) {
            report('chapter number used twice');
        }
        if (book.chapters.some(({ title }) => !title)) {
            report('chapter without a title');
        }
    }
    return errors;
};

/** Changes a person should confirm before they replace the previous build. */
export const findRegressions = (previous: Index, next: Index): string[] => {
    // An index published before there were language books has no list of them.
    const booksIn = ({ books, languageBooks = [] }: Partial<Index>) => [
        ...(books ?? []),
        ...languageBooks,
    ];
    const current = new Map(booksIn(next).map((book) => [book.slug, book]));
    return booksIn(previous).flatMap((before) => {
        const after = current.get(before.slug);
        if (!after) return [`${before.slug}: missing`];
        return [
            ...(after.cards < before.cards * (1 - MAX_CARD_LOSS)
                ? [`${before.slug}: ${before.cards} cards down to ${after.cards}`]
                : []),
            ...(after.license.url !== before.license.url
                ? [
                      `${before.slug}: license ${before.license.name} is now ${after.license.name}`,
                  ]
                : []),
        ];
    });
};

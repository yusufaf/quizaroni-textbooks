import { expect, test } from 'bun:test';
import { readCatalog, subjectOf } from '../src/catalog.ts';
import { findErrors, findRegressions } from '../src/check.ts';
import { toBookFile, toIndexBook, type Index } from '../src/output.ts';

const [catalogBook] = readCatalog([
    {
        title: 'Zorbs 2e',
        book_state: 'live',
        cnx_id: 'u-1',
        webview_rex_link: 'https://openstax.org/books/zorbs-2e/pages/1-introduction',
        license_url: 'http://creativecommons.org/licenses/by-nc-sa/4.0/',
        meta: { locale: 'en' },
        authors: [{ value: { name: 'Ann Example' } }],
        book_subjects: [{ subject_name: 'Science' }],
    },
]);
const card = { term: 'zorb', definition: 'round' };
const book = toBookFile(catalogBook!, [
    {
        number: 1,
        title: 'One',
        v1: { cards: [card], skipped: 2 },
        v2: { cards: [card, card], skipped: 1 },
    },
    {
        number: 2,
        title: 'Empty',
        v1: { cards: [], skipped: 1 },
        v2: { cards: [], skipped: 1 },
    },
], 'v1');

test('a book carries its license and credit, and only chapters with cards', () => {
    expect(book).toMatchObject({
        slug: 'zorbs-2e',
        subject: 'science',
        license: {
            name: 'CC BY-NC-SA 4.0',
            url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
        },
        attribution:
            'Zorbs 2e by Ann Example, OpenStax, CC BY-NC-SA 4.0. Access for free at https://openstax.org/books/zorbs-2e/pages/1-introduction',
        chapters: [{ number: 1, title: 'One', skipped: 2, cards: [card] }],
    });
    expect(toIndexBook(book, 3)).toMatchObject({ chapters: 1, cards: 1, skipped: 3 });
});

test('an unknown license stops the build', () => {
    expect(() =>
        readCatalog([
            {
                title: 'X',
                book_state: 'live',
                cnx_id: 'u',
                webview_rex_link: 'https://openstax.org/books/x/pages/1',
                license_url: 'https://example.com/all-rights-reserved',
                meta: { locale: 'en' },
                authors: [],
                book_subjects: [],
            },
        ])
    ).toThrow('Unknown license');
});

test('titles settle subjects that OpenStax files more broadly', () => {
    expect(subjectOf('World History, Volume 1', ['Humanities'])).toBe('history');
    expect(subjectOf('Principles of Economics 3e', ['Social Sciences'])).toBe(
        'business-economics'
    );
    expect(subjectOf('Introduction to Sociology', ['Social Sciences'])).toBe(
        'social-sciences'
    );
});

test('finds files the app would reject', () => {
    expect(findErrors([book])).toEqual([]);
    expect(findErrors([book, book])).toEqual(['zorbs-2e: slug used twice']);
    expect(
        findErrors([{ ...book, url: 'https://example.com/books/x/pages/1' }])
    ).toHaveLength(1);
    expect(
        findErrors([{ ...book, attribution: 'x'.repeat(1024 * 1024) }])
    ).toHaveLength(1);
});

test('finds lost books, lost cards and changed licenses', () => {
    const index = (changes: object): Index => ({
        publisher: 'OpenStax',
        books: [{ ...toIndexBook(book, 0), cards: 100, ...changes }],
        languageBooks: [],
        unavailable: [],
    });
    const before = index({});
    expect(findRegressions(before, index({ cards: 80 }))).toEqual([]);
    expect(findRegressions(before, index({ cards: 79 }))).toHaveLength(1);
    expect(
        findRegressions(before, index({ license: { name: 'Other', url: 'x' } }))
    ).toHaveLength(1);
    expect(findRegressions(before, { ...before, books: [] })).toEqual([
        'zorbs-2e: missing',
    ]);

    const course = {
        ...toIndexBook(book, 0),
        slug: 'course',
        publisher: 'Example',
        termLanguage: 'es',
        definitionLanguage: 'en',
    };
    const withCourse = { ...before, languageBooks: [course] };
    expect(findRegressions(withCourse, before)).toEqual(['course: missing']);
    const { languageBooks: _, ...older } = before;
    expect(findRegressions(older as Index, withCourse)).toEqual([]);
});

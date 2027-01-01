import { expect, test } from 'bun:test';
import { findErrors } from '../src/check.ts';
import {
    readLanguageBooks,
    toIndexLanguageBook,
    toLanguageBookFile,
} from '../src/languages.ts';
import { checkNotice, readWordList, SEMILLAS } from '../src/semillas.ts';

const page = (body: string) =>
    `<main><section data-type="chapter"><h1>01AB</h1>${body}</section><p>out = side</p></main>`;
const terms = (body: string) =>
    readWordList(page(body)).cards.map(({ term, definition }) => [
        term,
        definition,
    ]);

test('reads one entry a line, however the equals sign is spaced', () => {
    expect(
        terms(
            '<h3>A) Saludos (Greetings)</h3><p><strong>Buenos días</strong> = Good morning<br />\n<strong>la atleta</strong> =athlete<br data-start="1"><strong>la falda</strong>=skirt</p><p><b>el\nbrazo</b> = arm</p>'
        )
    ).toEqual([
        ['Buenos días', 'Good morning'],
        ['la atleta', 'athlete'],
        ['la falda', 'skirt'],
        ['el brazo', 'arm'],
    ]);
});

test('reads the verb table that has no equals signs', () => {
    expect(
        terms(
            '<table><tr><td>yo prefiero    I prefer</td></tr><tr><td>vosotros preferís      you all (in Spain) prefer</td></tr></table>'
        )
    ).toEqual([
        ['yo prefiero', 'I prefer'],
        ['vosotros preferís', 'you all (in Spain) prefer'],
    ]);
});

test("counts the entries that don't work as cards", () => {
    expect(
        readWordList(
            page(
                '<p>¿Cómo se dice&#8230;? = How do you say?<br>la clase de.. = class<br>ir + a = to go<br>leer = to read = leyendo<br>evolver (o-ue) = to return (an item)<br>Hola = Hello</p>'
            )
        )
    ).toEqual({ cards: [{ term: 'Hola', definition: 'Hello' }], skipped: 5 });
});

test('leaves out a wrong entry, not the right one for the same word', () => {
    expect(terms('<p>el sitio = sights<br>el sitio = site / place</p>')).toEqual(
        [['el sitio', 'site / place']]
    );
});

test('stops when the title, the authors or the license change', () => {
    const [book] = SEMILLAS;
    const notice = (
        title = 'Semillas: Elementary Spanish I',
        authors = 'Gabriela Olivares; eden jones; Rachel Klevar; and Giovanni Zimotti',
        license = 'https://creativecommons.org/licenses/by/4.0/'
    ) =>
        `<p><a property="dc:title">${title}</a> by <span property="cc:attributionName">${authors}</span> <a rel="license" href="${license}">x</a></p>`;
    expect(() => checkNotice(notice(), book!)).not.toThrow();
    expect(() => checkNotice(notice('Other'), book!)).toThrow('Title');
    expect(() => checkNotice(notice(undefined, 'A; and B'), book!)).toThrow(
        'Authors'
    );
    expect(() =>
        checkNotice(
            notice(
                undefined,
                undefined,
                'https://creativecommons.org/licenses/by-nc/4.0/'
            ),
            book!
        )
    ).toThrow('License');
    expect(() => checkNotice('<p>nothing</p>', book!)).toThrow();
});

test('the stored books are usable and carry their credit', async () => {
    const files = (await readLanguageBooks())
        .filter(({ publisher }) => publisher === 'University of Iowa')
        .map(toLanguageBookFile);
    expect(findErrors(files)).toEqual([]);
    expect(files.map(toIndexLanguageBook)).toMatchObject([
        { slug: 'elementary-spanish-i', chapters: 8, cards: 793, skipped: 27 },
        { slug: 'elementary-spanish-ii', chapters: 7, cards: 546, skipped: 16 },
    ]);
    for (const { license } of files) {
        expect(license).toEqual({
            name: 'CC BY 4.0',
            url: 'https://creativecommons.org/licenses/by/4.0/',
        });
    }
    expect(files[1]?.attribution).toStartWith(
        'Semillas: Elementary Spanish II by Rachel Klevar, Gabriela Olivares, Giovanni Zimotti, University of Iowa, CC BY 4.0.'
    );
    expect(files[0]).toMatchObject({
        title: 'Semillas: Elementary Spanish I',
        publisher: 'University of Iowa',
        subject: 'languages',
        termLanguage: 'es',
        definitionLanguage: 'en',
        attribution:
            'Semillas: Elementary Spanish I by Gabriela Olivares, eden jones, Rachel Klevar, Giovanni Zimotti, University of Iowa, CC BY 4.0. Read it for free at https://pressbooks.uiowa.edu/elementary-spanish-i/',
    });
    expect(files[0]?.chapters[0]).toMatchObject({
        number: 1,
        label: '01AB',
        title: 'Greetings, professions, numbers',
    });
    for (const { chapters } of files) {
        for (const { cards } of chapters) {
            const seen = new Set(cards.map(({ term }) => term.toLowerCase()));
            expect(seen.size).toBe(cards.length);
        }
    }
});

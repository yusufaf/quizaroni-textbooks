import { expect, test } from 'bun:test';
import { findErrors } from '../src/check.ts';
import {
    readLanguageBooks,
    toIndexLanguageBook,
    toLanguageBookFile,
} from '../src/languages.ts';
import { readPhrasebook, readWikivoyage } from '../src/wikivoyage.ts';

const read = (lines: string) =>
    readPhrasebook(`==Grammar==\n; no : non\n==Phrase list==\n===Basics===\n${lines}`);
const cards = (lines: string) =>
    read(lines).flatMap((section) =>
        section.cards.map(({ term, definition }) => `${term} = ${definition}`)
    );

test.each([
    ["; Yes. : Oui. (''WEE'')", 'Oui. = Yes.'],
    ['; ham:Schinken (SHIN-ken)', 'Schinken = ham'],
    ['; nine : neun (noyn)', 'neun = nine'],
    ["; Hi (''informal'') : Ciao. (''chow'')", 'Ciao. = Hi (informal)'],
    ['; Hey! (informal) : Ciao! (informal)', 'Ciao! (informal) = Hey! (informal)'],
    ["; I'm lost. : Je suis perdu(e). (''zhuh'')", "Je suis perdu(e). = I'm lost."],
    ["; noon (12<nowiki>:</nowiki>00): Mittag (''MIT-tahk'')", 'Mittag = noon (12:00)'],
    [
        "; How are you? : Come stai? (''informal'')(''koh STAHEE''), Come sta? (''formal'')(''koh STAH'')",
        'Come stai? (informal) / Come sta? (formal) = How are you?',
    ],
    ["; I can't. : Je (ne) peux pas. (''zhuh'')", "Je (ne) peux pas. = I can't."],
    ["; beef : [[Food|manzo]] (''MAHN'')", 'manzo = beef'],
])('reads %s', (line, card) => {
    expect(cards(line)).toEqual([card]);
});

test('puts "/" between several answers', () => {
    expect(
        cards(
            "; noon : zwölf Uhr ''or'' Mittag (''TSVOOLF oor'' or ''MIT-tahk'')\n; pork : porc (''POHR'') / cochon (''coh-SHONG'')\n; Please. : S'il vous plaît. (''seel''); Je vous prie. (''zhuh'')"
        )
    ).toEqual([
        'zwölf Uhr / Mittag = noon',
        'porc / cochon = pork',
        "S'il vous plaît. / Je vous prie. = Please.",
    ]);
});

test('keeps only the first answer when a remark follows', () => {
    expect(
        cards(
            "; Saturday : Samstag (''ZAMS-tahk''), in some regions \"Sonnabend\" (''ZON'')\n; beer : Bier (''beer'')<br>Note: ''ask for a kind''"
        )
    ).toEqual(['Samstag = Saturday', 'Bier = beer']);
});

test('leaves out what would not work as a card, and counts it', () => {
    const [section] = read(
        [
            "; Yes. : Oui. (''WEE'')",
            "; My name is ______ . : Je m'appelle ______ . (''zhuh'')",
            "; Do you know where ... is? : Wissen Sie, wo ... ist? (''VEE'')",
            "; hot/cold : heiß/kalt (''HAISS/KALT'')",
            "; Leave me alone. : Lass / Lassen Sie mich in Ruhe. (''LAHS'')",
            "; lunch : '''France''': déjeuner (''day''); '''Elsewhere''': dîner (''dee'')",
                "; Yes. : Oui. (''WEE'')",
            ': Note: not an entry',
        ].join('\n')
    );
    expect(section?.cards).toHaveLength(1);
    expect(section?.skipped).toBe(5);
});

test('skips signs and tables, and stops at the end of the phrase list', () => {
    expect(
        cards(
            '{{infobox|Signs|\n; OPEN : Ouvert\n{{x|y}}}}\n{|\n; a : b\n|}\n; no : non\n==Learn more==\n; c : d'
        )
    ).toEqual(['non = no']);
    expect(() => readPhrasebook('==Basics==')).toThrow('No phrase list');
});

test('leaves out listed entries, and stops when one is gone from the page', () => {
    const page = "==Phrase list==\n===Basics===\n; tea : tè (''teh'')\n; Yes : Sì (''see'')";
    expect(readPhrasebook(page, { leftOut: ['tè = tea'] })).toEqual([
        { title: 'Basics', skipped: 1, cards: [{ term: 'Sì', definition: 'Yes' }] },
    ]);
    expect(() => readPhrasebook(page, { leftOut: ['te = tea'] })).toThrow(
        'No longer on the page: te = tea'
    );
});

test('writes out joined answers, and stops when one is gone from the page', () => {
    const page = "==Phrase list==\n===Basics===\n; Help! : ¡Socorro!, ¡Ayuda! (''soh'')";
    const writtenOut = { '¡Socorro!, ¡Ayuda! = Help!': '¡Socorro! / ¡Ayuda!' };
    expect(readPhrasebook(page, { writtenOut })[0]?.cards).toEqual([
        { term: '¡Socorro! / ¡Ayuda!', definition: 'Help!' },
    ]);
    expect(() =>
        readPhrasebook(page, { writtenOut: { 'a = b': 'c' } })
    ).toThrow('No longer on the page: a = b');
});

test('stops when a version belongs to another page', async () => {
    const answer = JSON.stringify({
        query: { pages: [{ title: 'Paris', revisions: [] }] },
    });
    const source = { language: 'French', tag: 'fr', revision: 1 };
    await expect(readWikivoyage(source, async () => answer)).rejects.toThrow(
        'Version 1 is of Paris'
    );
});

test('the stored phrasebooks can be published', async () => {
    const books = (await readLanguageBooks()).filter(
        ({ publisher }) => publisher === 'Wikivoyage'
    );
    const files = books.map(toLanguageBookFile);
    expect(findErrors(files)).toEqual([]);
    expect(
        files.map(toIndexLanguageBook).map(({ slug, cards }) => [slug, cards])
    ).toEqual([
        ['french-phrasebook', 348],
        ['german-phrasebook', 332],
        ['italian-phrasebook', 276],
        ['spanish-phrasebook', 317],
    ]);
    expect(files[0]?.attribution).toBe(
        'French phrasebook by its contributors, Wikivoyage, CC BY-SA 4.0. Read it for free at https://en.wikivoyage.org/wiki/French_phrasebook'
    );
    for (const { term, definition } of files.flatMap(({ chapters }) =>
        chapters.flatMap(({ cards }) => cards)
    )) {
        expect(`${term} ${definition}`).not.toMatch(/''|[_{}[\]<>|]|\p{Cc}|\.\./u);
    }
});

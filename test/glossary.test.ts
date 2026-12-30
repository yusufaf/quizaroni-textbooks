import { describe, expect, test } from 'bun:test';
import {
    readCollection,
    readModuleGlossary,
    readSourceChapters,
} from '../src/cnxml.ts';
import { readChapterPages, readPageGlossary } from '../src/site.ts';

const module = (definitions: string) => `<?xml version="1.0"?>
<document xmlns="http://cnx.rice.edu/cnxml" xmlns:m="http://www.w3.org/1998/Math/MathML">
<content><para>The <term>not a glossary term</term>.</para></content>
<glossary>${definitions}</glossary></document>`;
const definition = (term: string, ...meanings: string[]) =>
    `<definition><term>${term}</term>${meanings.map((m) => `<meaning>${m}</meaning>`).join('\n')}</definition>`;
const read = (...args: Parameters<typeof definition>) =>
    readModuleGlossary(module(definition(...args))).v1;

describe('source glossary', () => {
    test('reads plain cards on one line', () => {
        expect(
            read('<emphasis>zorb</emphasis>', 'a round\n   thing &amp; its   shell')
        ).toEqual({
            cards: [{ term: 'zorb', definition: 'a round thing & its shell' }],
            skipped: 0,
        });
    });

    test('keeps every meaning and every list item', () => {
        expect(read('zorb', 'first', 'second').cards[0]?.definition).toBe(
            'first; second'
        );
        expect(
            read('zorb', 'one of:<list><item>red</item>\n<item>blue</item></list>')
                .cards[0]?.definition
        ).toBe('one of: red; blue');
    });

    test('turns sub and superscripts into Unicode', () => {
        expect(read('Zo<sub>2</sub>', 'has Zb<sup>2+</sup> ions').cards).toEqual([
            { term: 'Zo₂', definition: 'has Zb²⁺ ions' },
        ]);
        expect(read('zorb', 'the 19<sup>th</sup> one').cards[0]?.definition).toBe(
            'the 19th one'
        );
    });

    test.each([
        ['a fraction', '<m:math><m:mfrac><m:mi>z</m:mi><m:mn>2</m:mn></m:mfrac></m:math>'],
        ['an image', '<media alt="x"><image src="x.png"/></media>'],
        ['a subscript Unicode lacks', 'z<sub>Q</sub>'],
        ['an unnumbered reference', 'see <link target-id="fig"/> for more'],
    ])('leaves out and counts a card with %s', (_, meaning) => {
        expect(read('zorb', meaning)).toEqual({ cards: [], skipped: 1 });
    });

    test('drops empty, repeated and see-only entries without counting them', () => {
        const glossary = module(
            [
                definition('zorb', 'round'),
                definition('zorb', 'round'),
                definition('orb', 'See zorb'),
                definition('blank', ' '),
                definition('see-saw', 'see how it tips: a plank that rocks on a pivot when two people sit on its ends'),
                '<definition><term>alone</term></definition>',
            ].join('')
        );
        const { cards, skipped } = readModuleGlossary(glossary).v1;
        expect(cards.map(({ term }) => term)).toEqual(['zorb', 'see-saw']);
        expect(skipped).toBe(0);
    });
});

describe('source book', () => {
    const collection = `<col:collection xmlns:col="http://cnx.rice.edu/collxml" xmlns:md="http://cnx.rice.edu/mdml">
<col:metadata><md:title>Zorbs</md:title><md:uuid>u-1</md:uuid></col:metadata><col:content>
<col:module document="preface"/>
<col:subcollection><md:title>Unit</md:title><col:content>
 <col:subcollection><md:title>One</md:title><col:content><col:module document="a"/><col:module document="b"/></col:content></col:subcollection>
</col:content></col:subcollection>
<col:subcollection><md:title>Two</md:title><col:content><col:module document="b"/></col:content></col:subcollection>
</col:content></col:collection>`;

    test('numbers chapters across units and joins their modules', async () => {
        const book = readCollection(collection);
        expect(book.uuid).toBe('u-1');
        const chapters = await readSourceChapters(book, async (id) =>
            module(definition(id, 'text') + definition('both', 'same'))
        );
        expect(
            chapters.map(({ number, title, v1 }) => [
                number,
                title,
                v1.cards.map(({ term }) => term),
            ])
        ).toEqual([
            [1, 'One', ['a', 'both', 'b']],
            [2, 'Two', ['b', 'both']],
        ]);
    });
});

describe('website', () => {
    test('finds the key terms page of each chapter', () => {
        const chapter = (number: string, slug: string) => ({
            title: `<span class="os-number">${number}</span><span> </span><span>Zorb ${number}</span>`,
            toc_type: 'chapter',
            contents: [
                { title: 'Intro', slug: `${number}-introduction` },
                { title: 'End', contents: [{ title: 'x', slug }] },
            ],
        });
        const state = {
            content: {
                book: {
                    tree: {
                        title: 'Book',
                        contents: [
                            { title: 'Preface', slug: 'preface' },
                            {
                                title: 'Unit',
                                toc_type: 'unit',
                                contents: [chapter('1', '1-key-terms')],
                            },
                            chapter('2', '2-summary'),
                            chapter('10', '10-glossary'),
                        ],
                    },
                },
            },
        };
        expect(
            readChapterPages(
                `<script>window.__PRELOADED_STATE__ = ${JSON.stringify(state).replaceAll('</', '\\u003c/')}</script>`
            )
        ).toEqual([
            { number: 1, title: 'Zorb 1', slug: '1-key-terms' },
            { number: 10, title: 'Zorb 10', slug: '10-glossary' },
        ]);
    });

    test('reads a formula on a page', () => {
        expect(
            readPageGlossary(
                '<dl><dt>zorb</dt><dd>so <math><semantics><mrow><mi>z</mi><mspace width="0.2em"/><mo>=</mo><mn>2</mn></mrow><annotation-xml><mi>z</mi></annotation-xml></semantics></math></dd></dl>'
            ).v1.cards
        ).toEqual([{ term: 'zorb', definition: 'so z = 2' }]);
    });

    test('reads a glossary page', () => {
        expect(
            readPageGlossary(
                `<dl><dt><em>zorb</em></dt> <dd>round</dd><dd>hollow</dd></dl>
                 <dl><dt>zed</dt><dd><math><msqrt><mi>z</mi></msqrt></math></dd></dl>`
            )
        ).toEqual({
            v1: {
                cards: [{ term: 'zorb', definition: 'round; hollow' }],
                skipped: 1,
            },
            v2: {
                cards: [
                    { term: 'zorb', definition: 'round; hollow' },
                    { term: 'zed', definition: '\\(\\sqrt{z}\\)' },
                ],
                skipped: 0,
            },
        });
    });
});

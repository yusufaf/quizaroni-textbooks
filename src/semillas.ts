import { isTag, isText, type AnyNode, type Element } from 'domhandler';
import { findOne, getElementsByTagName, textContent } from 'domutils';
import { parseDocument } from 'htmlparser2';
import type { License } from './catalog.ts';
import type { Card, Glossary } from './glossary.ts';
import type { LanguageBook } from './languages.ts';

type Lesson = { label: string; title: string; page: string };
type Source = Omit<LanguageBook, 'chapters'> & { lessons: Lesson[] };

const CC_BY: License = {
    name: 'CC BY 4.0',
    url: 'https://creativecommons.org/licenses/by/4.0/',
};
const SHARED = {
    publisher: 'University of Iowa',
    subject: 'languages',
    license: CC_BY,
    termLanguage: 'es',
    definitionLanguage: 'en',
    changes:
        "Word lists only, taken out of the book and turned into plain text. The words and translations are the book's own. Entries that don't work as cards, such as unfinished sentences, are left out. The English lesson names are ours.",
};

export const SEMILLAS: Source[] = [
    {
        ...SHARED,
        slug: 'elementary-spanish-i',
        title: 'Semillas: Elementary Spanish I',
        authors: [
            'Gabriela Olivares',
            // Written in lower case in the book.
            'eden jones',
            'Rachel Klevar',
            'Giovanni Zimotti',
        ],
        url: 'https://pressbooks.uiowa.edu/elementary-spanish-i/',
        lessons: [
            ['01AB', 'Greetings, professions, numbers', '01-vocabulary'],
            ['01CD', 'Studies, days, months', '01cd-vocabulary-list'],
            ['02AB', 'My city or town', '02ab-vocabulary-list'],
            ['02CD', 'My home, colors, numbers', '02cd-vocabulary-list'],
            ['03AB', 'Family, time, routine', 'vocabulary-lesson-ab'],
            ['03CD', 'Clothing, the body, weather', '03-cb-vocabulary-list'],
            ['04AB', 'Food and drinks', '04-ab-vocabulary-list'],
            ['04CD', 'Trips and travel', '04-cd-vocabulary-list'],
        ].map(toLesson),
    },
    {
        ...SHARED,
        slug: 'elementary-spanish-ii',
        title: 'Semillas: Elementary Spanish II',
        authors: ['Rachel Klevar', 'Gabriela Olivares', 'Giovanni Zimotti'],
        url: 'https://pressbooks.uiowa.edu/elementary-spanish-ii/',
        // Several of the book's addresses are one lesson behind its headings.
        lessons: [
            ['05AB', 'Trips and activities', '05ab-vocabulary'],
            ['05CD', 'Holidays and cooking', 'chapter-1'],
            ['06AB', 'Hygiene, habits, pet care', '05cd-vocabulary-list'],
            ['06CD', 'School years and childhood', '06ab-vocabulary-list'],
            ['07AB', 'The outdoors', '06cd-vocabulary-list'],
            ['07CD', 'Sports and music', '07cd-vocabulary-list'],
            ['08AB', 'Shopping', '08ab-vocabulary-list'],
        ].map(toLesson),
    },
];

function toLesson([label = '', title = '', page = '']: string[]): Lesson {
    return { label, title, page };
}

const BLOCKS = /^(p|li|h[1-6]|div|tr|td|th|header|section)$/;

/** The text line by line, as a reader sees it. */
const readLines = (root: Element): string[] => {
    let text = '';
    const walk = (node: AnyNode) => {
        if (isText(node)) {
            // A line break in the source is only a space on the page.
            text += node.data.replace(/\n/g, ' ');
        } else if (isTag(node) && node.name === 'br') {
            text += '\n';
        } else if (isTag(node) && !/^(script|style)$/.test(node.name)) {
            const isBlock = BLOCKS.test(node.name);
            if (isBlock) text += '\n';
            node.children.forEach(walk);
            if (isBlock) text += '\n';
        }
    };
    walk(root);
    return text.split('\n');
};

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

const UNFINISHED = /…|\.\.|_{2,}|[+=]/;
const NOT_CARDS = new Set([
    // A heading written like an entry.
    'Verbos como gustar = Verbs like gustar',
    // Misprints.
    'evolver (o-ue) = to return (an item)',
    'creer (y-3rd) = to believed',
    // Wrong: 1,000 is "mil", pintxos are Basque, and a "sitio" is a site.
    'un mil = one thousand',
    'el pintxo = appetizer (in Galicia)',
    'el sitio = sights',
    // Green beans are "judías verdes", and a "maestra" mostly teaches children.
    'las judías / las habichuelas = green beans',
    'la maestra = high-school teacher',
]);

export const readWordList = (html: string): Glossary => {
    const section = findOne(
        ({ name, attribs }) =>
            name === 'section' && attribs['data-type'] === 'chapter',
        parseDocument(html).children
    );
    if (!section) throw new Error('No chapter in the page');
    const cards = new Map<string, Card>();
    let skipped = 0;
    const add = (term: string, definition: string) => {
        if (!term || !definition) return;
        if (
            UNFINISHED.test(`${term} ${definition}`) ||
            NOT_CARDS.has(`${term} = ${definition}`)
        ) {
            skipped++;
            return;
        }
        const card = { term, definition };
        cards.set(JSON.stringify(card), card);
    };
    for (const line of readLines(section)) {
        const equals = line.indexOf('=');
        // "yo prefiero    I prefer", the only entries without an equals sign.
        const columns = /^\s*(yo|tú|ella|nosotros|vosotros|ellos)\s\S+\s{2,}/.exec(
            line
        );
        if (equals >= 0) {
            add(clean(line.slice(0, equals)), clean(line.slice(equals + 1)));
        } else if (columns) {
            add(clean(columns[0]), clean(line.slice(columns[0].length)));
        }
    }
    return { cards: [...cards.values()], skipped };
};

/** Stops when the page's own notice no longer says what we credit. */
export const checkNotice = (
    html: string,
    book: Pick<Source, 'title' | 'authors' | 'license'>
): void => {
    const page = parseDocument(html).children;
    const property = (name: string) =>
        textContent(findOne(({ attribs }) => attribs.property === name, page) ?? []);
    const title = clean(property('dc:title'));
    const names = clean(property('cc:attributionName'))
        .split(/; (?:and )?/)
        .join(', ');
    const licenses = getElementsByTagName('a', page)
        .filter(({ attribs }) => attribs.rel === 'license')
        .map(({ attribs }) => attribs.href);
    if (title !== book.title) throw new Error(`Title is now ${title}`);
    if (names !== book.authors.join(', ')) throw new Error(`Authors are now ${names}`);
    if (licenses.length === 0 || licenses.some((url) => url !== book.license.url)) {
        throw new Error(`License is now ${licenses.join(', ')}`);
    }
};

const PAUSE_MS = 1000;

export const readSemillas = async (
    { lessons, ...book }: Source,
    fetchPage: (url: string) => Promise<string>
): Promise<LanguageBook> => {
    const chapters: LanguageBook['chapters'] = [];
    // One page at a time, to go easy on the site.
    for (const { label, title, page } of lessons) {
        if (chapters.length > 0) await Bun.sleep(PAUSE_MS);
        const html = await fetchPage(`${book.url}chapter/${page}/`);
        checkNotice(html, book);
        const { cards, skipped } = readWordList(html);
        chapters.push({
            number: chapters.length + 1,
            label,
            title,
            skipped,
            cards,
        });
    }
    return { ...book, chapters };
};

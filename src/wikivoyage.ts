import type { License } from './catalog.ts';
import type { Card } from './glossary.ts';
import type { LanguageBook } from './languages.ts';
import { LEFT_OUT, WRITTEN_OUT } from './phrases-left-out.ts';

type Phrasebook = {
    language: string;
    tag: string;
    /** The version of the page that was read through before it was added. */
    revision: number;
};

export const PHRASEBOOKS: Phrasebook[] = [
    { language: 'French', tag: 'fr', revision: 5384205 },
    { language: 'German', tag: 'de', revision: 5454144 },
    { language: 'Italian', tag: 'it', revision: 5418579 },
    { language: 'Spanish', tag: 'es', revision: 5294839 },
];

const CC_BY_SA: License = {
    name: 'CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
};

export type PhraseSection = { title: string; skipped: number; cards: Card[] };

const SOUND = '\u0001';
const COLON = '\u0002';
const TEMPLATE = '\u0003';

/** Without templates, tables, files and comments, which hold no plain entries. */
const withoutBlocks = (wikitext: string): string => {
    let text = wikitext
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<nowiki>(.*?)<\/nowiki>/g, (_, inner: string) =>
            inner.replaceAll(':', COLON)
        )
        .replace(/\{\{lang\|[^|{}]*\|([^|{}]*)\}\}/gi, '$1');
    for (let before = ''; before !== text; ) {
        before = text;
        // Innermost first. The mark makes a line that held one doubtful.
        text = text.replace(/\{\{[^{}]*\}\}/g, TEMPLATE);
    }
    return text.replace(/^\{\|[\s\S]*?^\|\}/gm, '');
};

const clean = (text: string) =>
    text
        .replaceAll(COLON, ':')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/\s+([,.;])/g, '$1')
        .trim();

const unlink = (text: string) =>
    text.replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, '$1');

const NOTE =
    /^(?:very )?(?:formal|informal|familiar|polite|singular|plural|male|female|masculine|feminine|m|f|pl|sg)\.?$/i;
/** Words that can be left out, as the pages write them. */
const OPTIONAL = /^(?:ne|je suis|bien)$/i;
/** Matches brackets with at most one pair inside them. */
const BRACKETS = /[([]((?:[^()[\]]|[([][^()[\]]*[)\]])*)[)\]]/g;

/**
 * The phrase without its sound spellings, as all the answers and then only the
 * first, for entries that go on with a remark.
 */
const readPhrases = (raw: string): string[] => {
    let text = unlink(raw)
        .replace(/<br\s*\/?>.*$/, '')
        // Notes are often in italics too, right before the sound spelling.
        .replace(/\(''([^'()]*)''\)/g, (whole, inner: string) =>
            NOTE.test(inner.trim()) ? `(${inner.trim()})` : whole
        )
       .replace(/''\s*or\s*''/g, ' or ');
    const hadSound = /\(\s*[^()]*''/.test(text);
    text = text.replace(BRACKETS, (whole, inner: string) =>
        // Some sound spellings lack the italics, but have a stressed syllable.
        inner.includes("''") || /[A-Z]{2}/.test(inner) ? SOUND : whole
    );
    // Without italics, the brackets at the end are the sound spelling.
    if (!hadSound) {
        text = text.replace(/\s\(([^()]*)\)\s*([.!?]?)\s*$/, (whole, inner: string) =>
            NOTE.test(inner.trim()) ? whole : SOUND
        );
    }
    const [first = ''] = text.split(SOUND);
    text = text.replace(new RegExp(`${SOUND}[\\s${SOUND}.]*$`), '');
    text = text.replace(
        new RegExp(`\\s*${SOUND}\\s*(?:[,;:/]\\s*(?:or\\b)?|\\bor\\b)\\s*`, 'g'),
        ' / '
    );
    return [text, first].map((phrase) =>
        clean(phrase.replace(/,?\s+or\s+/g, ' / '))
    );
};

const readMeaning = (raw: string): string =>
    clean(unlink(raw).replace(/'{2,}/g, ''));

const DOUBTFUL = /[\u0001\u0003_<>{}[\]=:|"“”„;~]|\.{2,}|…|''|\blit\b|\bnote\b/i;

// German names listed the other way round, with misspelled English ones.
const SKIPPED_SECTIONS = new Set(['Place names']);

const isClear = (phrase: string, meaning: string): boolean => {
    if (DOUBTFUL.test(phrase) || /[\u0003_<>{}[\]=|]|\.{2,}|…/.test(meaning)) return false;
    // "for one / two" and its answer: either half would count as the whole.
    if (phrase.includes('/') && meaning.includes('/')) return false;
    // "Lass / Lassen Sie mich" is one phrase, not two answers.
    const lengths = phrase.split(/\s\/\s|\s\/|\/\s/).map((part) => part.trim().split(' ').length);
    if (Math.max(...lengths) - Math.min(...lengths) > 1) return false;
    // A sound spelling that lost its brackets, or brackets that don't close.
    if (/[a-z]-[A-Z]{2}|[A-Z]{2}-[a-z]/.test(phrase)) return false;
    if (phrase.split('(').length !== phrase.split(')').length) return false;
    if (/^\/|[/-]$/.test(phrase)) return false;
    // Whatever is left in brackets has to be a note or an optional ending.
    return [...phrase.matchAll(BRACKETS)].every(
        ([whole, inner = '']) =>
            NOTE.test(inner) ||
            OPTIONAL.test(inner) || /\S/.test(phrase[phrase.indexOf(whole) - 1] ?? ' ')
    );
};

/** The phrase list, one section for each of its main headings. */
export const readPhrasebook = (
    wikitext: string,
    {
        leftOut = [],
        writtenOut = {},
        onDoubt = () => {},
    }: {
        leftOut?: readonly string[];
        writtenOut?: Readonly<Record<string, string>>;
        /** Hears of each line that is left out, or shortened to one answer. */
        onDoubt?: (line: string, card?: Card) => void;
    } = {}
): PhraseSection[] => {
    const [, list] = wikitext.split(/^==\s*Phrase list\s*==\s*$/m);
    if (list === undefined) throw new Error('No phrase list in the page');
    const unused = new Set([...leftOut, ...Object.keys(writtenOut)]);
    const sections: (PhraseSection & { seen: Set<string> })[] = [];
    for (const line of withoutBlocks(list.split(/^==[^=]/m)[0] ?? '').split('\n')) {
        const heading = /^===\s*([^=]+?)\s*===\s*$/.exec(line)?.[1];
        if (heading) {
            sections.push({ title: heading, skipped: 0, cards: [], seen: new Set() });
            continue;
        }
        const section = sections.at(-1);
        const entry = /^;\s*(.+?)\s*:\s*(.*\S)\s*$/.exec(line);
        if (!section || !entry) continue;
        const [, left = '', right = ''] = entry;
        const phrases = readPhrases(right);
        const definition = readMeaning(left);
        const term = phrases.find(
            (phrase) => phrase && isClear(phrase, definition)
        );
        const name = `${term} = ${definition}`;
        if (!term || !definition || leftOut.includes(name)) {
            unused.delete(name);
            section.skipped++;
            onDoubt(line);
            continue;
        }
        if (term !== phrases[0]) onDoubt(line, { term, definition });
        unused.delete(name);
        const card = { term: writtenOut[name] ?? term, definition };
        const key = JSON.stringify(card);
        if (section.seen.has(key)) continue;
        section.seen.add(key);
        section.cards.push(card);
    }
    if (unused.size > 0) {
        throw new Error(`No longer on the page: ${[...unused].join('; ')}`);
    }
    return sections
        .filter(
            ({ title, cards }) => cards.length > 0 && !SKIPPED_SECTIONS.has(title)
        )
        .map(({ seen: _, ...section }) => section);
};

export const readWikivoyage = async (
    { language, tag, revision }: Phrasebook,
    fetchPage: (url: string) => Promise<string>
): Promise<LanguageBook> => {
    const { query } = JSON.parse(
        await fetchPage(
            `https://en.wikivoyage.org/w/api.php?action=query&prop=revisions&rvprop=timestamp|content&rvslots=main&format=json&formatversion=2&revids=${revision}`
        )
    );
    const page = query.pages?.[0];
    if (page?.title !== `${language} phrasebook`) {
        throw new Error(`Version ${revision} is of ${page?.title}`);
    }
    const [{ timestamp, slots }] = page.revisions;
    const date = new Date(timestamp).toLocaleDateString('en-GB', {
        dateStyle: 'long',
        timeZone: 'UTC',
    });
    return {
        slug: `${language.toLowerCase()}-phrasebook`,
        title: `${language} phrasebook`,
        publisher: 'Wikivoyage',
        authors: [],
        subject: 'languages',
        license: CC_BY_SA,
        termLanguage: tag,
        definitionLanguage: 'en',
        url: `https://en.wikivoyage.org/wiki/${language}_phrasebook`,
        changes: `Phrases only, taken out of the page as it was on ${date} (https://en.wikivoyage.org/w/index.php?oldid=${revision}) and turned into plain text. Sound spellings, remarks, boxes such as signs, sentences with a gap to fill in and entries that don't work as cards are left out. Where the page lists several answers they are separated by "/", or only one is kept. Some joined answers are written out in full.`,
        chapters: readPhrasebook(slots.main.content, {
            leftOut: LEFT_OUT[tag],
            writtenOut: WRITTEN_OUT[tag],
        }).map((section, i) => ({
            number: i + 1,
            ...section,
        })),
    };
};

import type { License } from './catalog.ts';
import type { Card } from './glossary.ts';
import type { LanguageBook } from './languages.ts';

type Phrasebook = {
    language: string;
    tag: string;
    /** The version of the page that was read through before it was added. */
    revision: number;
    date: string;
};

export const PHRASEBOOKS: Phrasebook[] = [
    { language: 'French', tag: 'fr', revision: 5384205, date: '10 October 2026' },
    { language: 'German', tag: 'de', revision: 5454144, date: '10 December 2026' },
    { language: 'Italian', tag: 'it', revision: 5418579, date: '4 November 2026' },
    { language: 'Spanish', tag: 'es', revision: 5294839, date: '19 June 2026' },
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
/** Matches brackets with at most one pair inside them. */
const BRACKETS = /[([]((?:[^()[\]]|[([][^()[\]]*[)\]])*)[)\]]/g;

/**
 * The phrase without its sound spellings, as all the answers and then only the
 * first, for entries that go on with a remark.
 */
const readPhrases = (raw: string): string[] => {
    let text = unlink(raw).replace(/<br\s*\/?>.*$/, '').replace(/''\s*or\s*''/g, ' or ');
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

/** Mistakes on the pages, as "phrase = meaning". */
const WRONG = new Set([
    'Kaffee = tea (meal)',
    'verschlucken = Swallowed',
    'brechen = Vomiting',
    'England = England, Wales, Scotland, Northern Ireland, and Ireland',
    'Ich möchte die Spaghetti, ohne Käse = Without, e.g. I would like spaghetti without cheese',
    'horaire = hourly',
    'bouchon = queue',
    "C'e una cassaforte? = Is there a safe?",
    '¡Un brindi! = A toast!',
    '¡Para ladrón! = Stop thief!',
    'Que pase (formal)/pases (informal) un buen día = Have a good day',
    "23 de febrero, date of a failed coup d'état in Spain = 23-F",
]);
// German names listed the other way round, with misspelled English ones.
const SKIPPED_SECTIONS = new Set(['Place names']);

const isClear = (phrase: string, meaning: string): boolean => {
    if (WRONG.has(`${phrase} = ${meaning}`)) return false;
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
            NOTE.test(inner) || /\S/.test(phrase[phrase.indexOf(whole) - 1] ?? ' ')
    );
};

/** The phrase list, one section for each of its main headings. */
export const readPhrasebook = (
    wikitext: string,
    onSkip: (line: string) => void = () => {}
): PhraseSection[] => {
    const [, list] = wikitext.split(/^==\s*Phrase list\s*==\s*$/m);
    if (list === undefined) throw new Error('No phrase list in the page');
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
        if (!term || !definition) {
            section.skipped++;
            onSkip(line);
            continue;
        }
        const key = JSON.stringify([term, definition]);
        if (section.seen.has(key)) continue;
        section.seen.add(key);
        section.cards.push({ term, definition });
    }
    return sections
        .filter(
            ({ title, cards }) => cards.length > 0 && !SKIPPED_SECTIONS.has(title)
        )
        .map(({ seen: _, ...section }) => section);
};

export const readWikivoyage = async (
    { language, tag, revision, date }: Phrasebook,
    fetchPage: (url: string) => Promise<string>
): Promise<LanguageBook> => {
    const wikitext = await fetchPage(
        `https://en.wikivoyage.org/w/index.php?oldid=${revision}&action=raw`
    );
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
        changes: `Phrases only, taken out of the page as it was on ${date} (version ${revision}) and turned into plain text. Sound spellings, signs, sentences with a gap to fill in and entries that don't work as cards are left out. Where the page lists several answers they are separated by "/", or only the first is kept.`,
        chapters: readPhrasebook(wikitext).map((section, i) => ({
            number: i + 1,
            ...section,
        })),
    };
};

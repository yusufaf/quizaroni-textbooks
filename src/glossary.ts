import type { Element } from 'domhandler';
import { mathText, NotPlainText, plainText } from './text.ts';

export type Card = { term: string; definition: string };
export type Glossary = { cards: Card[]; skipped: number };
/** The same glossary in the feed without LaTeX and the one with it. */
export type Glossaries = { v1: Glossary; v2: Glossary };
export type Chapter = { number: number; title: string } & Glossaries;

// "See mitosis" points at another entry and teaches nothing by itself.
const ONLY_SEE = /^see (also )?\S.{0,60}$/i;

type Entry = { term: Element | undefined; meanings: Element[] };

export const buildGlossaries = (entries: Entry[]): Glossaries => ({
    v1: buildGlossary(entries, plainText),
    v2: buildGlossary(entries, mathText),
});

const buildGlossary = (
    entries: Entry[],
    read: (element: Element) => string
): Glossary => {
    const cards = new Map<string, Card>();
    let skipped = 0;
    for (const { term, meanings } of entries) {
        if (!term || meanings.length === 0) continue;
        try {
            const card = {
                term: read(term),
                definition: meanings.map((meaning) => read(meaning)).filter(Boolean).join('; '),
            };
            if (!card.term || !card.definition) continue;
            if (ONLY_SEE.test(card.definition)) continue;
            cards.set(JSON.stringify(card), card);
        } catch (error) {
            if (!(error instanceof NotPlainText)) throw error;
            skipped++;
        }
    }
    return { cards: [...cards.values()], skipped };
};

export const mergeGlossaries = (parts: Glossaries[]): Glossaries => ({
    v1: merge(parts.map(({ v1 }) => v1)),
    v2: merge(parts.map(({ v2 }) => v2)),
});

const merge = (parts: Glossary[]): Glossary => ({
    cards: [
        ...new Map(
            parts
                .flatMap(({ cards }) => cards)
                .map((card) => [JSON.stringify(card), card])
        ).values(),
    ],
    skipped: parts.reduce((sum, { skipped }) => sum + skipped, 0),
});

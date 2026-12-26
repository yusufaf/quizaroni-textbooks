import type { Element } from 'domhandler';
import { NotPlainText, plainText } from './text.ts';

export type Card = { term: string; definition: string };
export type Glossary = { cards: Card[]; skipped: number };
export type Chapter = Glossary & { number: number; title: string };

// "See mitosis" points at another entry and teaches nothing by itself.
const ONLY_SEE = /^see (also )?\S.{0,60}$/i;

export const buildGlossary = (
    entries: { term: Element | undefined; meanings: Element[] }[]
): Glossary => {
    const cards = new Map<string, Card>();
    let skipped = 0;
    for (const { term, meanings } of entries) {
        if (!term || meanings.length === 0) continue;
        try {
            const card = {
                term: plainText(term),
                definition: meanings.map(plainText).filter(Boolean).join('; '),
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

export const mergeGlossaries = (parts: Glossary[]): Glossary => ({
    cards: [
        ...new Map(
            parts
                .flatMap(({ cards }) => cards)
                .map((card) => [JSON.stringify(card), card])
        ).values(),
    ],
    skipped: parts.reduce((sum, { skipped }) => sum + skipped, 0),
});

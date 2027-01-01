import { fetchPage } from './fetch-page.ts';
import { languageBookPath } from './languages.ts';
import { toJson } from './output.ts';
import type { LanguageBook } from './languages.ts';
import { readSemillas, SEMILLAS } from './semillas.ts';
import { PHRASEBOOKS, readWikivoyage } from './wikivoyage.ts';

const save = async (book: LanguageBook) => {
    await Bun.write(languageBookPath(book.slug), toJson(book));
    console.log(book.title);
    for (const { label, title, skipped, cards } of book.chapters) {
        console.log(`  ${label ?? ''}  ${cards.length} cards, ${skipped} left out  ${title}`);
    }
};

// `bun run fetch:languages phrasebooks` leaves the other source alone.
const only = process.argv[2];
if (only && !['semillas', 'phrasebooks'].includes(only)) {
    throw new Error(`Unknown source ${only}`);
}
if (!only || only === 'semillas') {
    for (const source of SEMILLAS) await save(await readSemillas(source, fetchPage));
}
if (!only || only === 'phrasebooks') {
    for (const source of PHRASEBOOKS) {
        await save(await readWikivoyage(source, fetchPage));
        // To go easy on the site.
        await Bun.sleep(1000);
    }
}

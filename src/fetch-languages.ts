import { fetchPage } from './fetch-page.ts';
import { languageBookPath } from './languages.ts';
import { toJson } from './output.ts';
import { readSemillas, SEMILLAS } from './semillas.ts';

for (const source of SEMILLAS) {
    const book = await readSemillas(source, fetchPage);
    await Bun.write(languageBookPath(book.slug), toJson(book));
    console.log(book.title);
    for (const { label, title, skipped, cards } of book.chapters) {
        console.log(`  ${label}  ${cards.length} cards, ${skipped} left out  ${title}`);
    }
}

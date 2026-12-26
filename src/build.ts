import { mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { $ } from 'bun';
import { fetchCatalog } from './catalog.ts';
import { findErrors, findRegressions } from './check.ts';
import {
    readCollection,
    readSourceChapters,
    type Collection,
} from './cnxml.ts';
import { toBookFile, toIndexBook, toJson, type Index } from './output.ts';
import { readSiteChapters } from './site.ts';

const SOURCES = process.env.SOURCES_DIR ?? '.sources';
const OUTPUT = 'v1';

const fetchPage = async (url: string): Promise<string> => {
    for (let attempt = 1; ; attempt++) {
        try {
            const response = await fetch(url, {
                headers: { 'User-Agent': 'open-textbook-glossaries/1.0' },
                signal: AbortSignal.timeout(30_000),
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.text();
        } catch (error) {
            if (attempt === 3) throw new Error(`${url}: ${error}`);
            await Bun.sleep(attempt * 2000);
        }
    }
};

/** Text only: without the filter and sparse checkout these are many gigabytes. */
const cloneSources = async () => {
    await mkdir(SOURCES, { recursive: true });
    const names =
        await $`gh repo list openstax --limit 1000 --no-archived --json name --jq '.[].name | select(startswith("osbooks-"))'`.text();
    const queue = names.trim().split('\n');
    const worker = async () => {
        for (let name = queue.pop(); name; name = queue.pop()) {
            const dir = join(SOURCES, name);
            await rm(dir, { recursive: true, force: true });
            await $`git clone -q --depth 1 --filter=blob:none --sparse https://github.com/openstax/${name}.git ${dir}`;
            await $`git -C ${dir} sparse-checkout set collections modules`.quiet();
        }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
};

type Source = { collection: Collection; dir: string };

const readSources = async (): Promise<Map<string, Source>> => {
    const sources = new Map<string, Source>();
    for (const repo of await readdir(SOURCES)) {
        const dir = join(SOURCES, repo);
        const files = await readdir(join(dir, 'collections')).catch(() => []);
        for (const file of files.filter((name) => name.endsWith('.xml'))) {
            const collection = readCollection(
                await Bun.file(join(dir, 'collections', file)).text()
            );
            if (sources.has(collection.uuid)) {
                throw new Error(`Two sources for book ${collection.uuid}`);
            }
            sources.set(collection.uuid, { collection, dir });
        }
    }
    return sources;
};

if (!process.env.SOURCES_DIR) await cloneSources();
const [catalog, sources] = await Promise.all([
    fetchCatalog(fetchPage),
    readSources(),
]);

const results = [];
for (const book of catalog) {
    const source = sources.get(book.uuid);
    const chapters = source
        ? await readSourceChapters(source.collection, (id) =>
              Bun.file(join(source.dir, 'modules', id, 'index.cnxml')).text()
          )
        : await readSiteChapters(book.url, fetchPage);
    const file = toBookFile(book, chapters);
    const skipped = chapters.reduce((sum, chapter) => sum + chapter.skipped, 0);
    results.push({ file, entry: toIndexBook(file, skipped) });
    console.log(
        [
            source ? 'source ' : 'website',
            String(file.chapters.length).padStart(3),
            String(results.at(-1)!.entry.cards).padStart(5),
            String(skipped).padStart(4),
            book.title,
        ].join('  ')
    );
}

const byTitle = (a: { title: string }, b: { title: string }) =>
    a.title.localeCompare(b.title, 'en');
const usable = results.filter(({ entry }) => entry.cards > 0);
const index: Index = {
    publisher: 'OpenStax',
    books: usable.map(({ entry }) => entry).sort(byTitle),
    unavailable: results
        .filter(({ entry }) => entry.cards === 0)
        .map(({ file }) => file.title)
        .sort((a, b) => a.localeCompare(b, 'en')),
};
console.log(
    `${index.books.length} books, ${index.books.reduce((sum, { cards }) => sum + cards, 0)} cards`
);

const errors = findErrors(usable.map(({ file }) => file));
const previous = Bun.file(join(OUTPUT, 'index.json'));
if ((await previous.exists()) && !process.env.ACCEPT_CHANGES) {
    errors.push(...findRegressions(await previous.json(), index));
}
if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
}

await rm(OUTPUT, { recursive: true, force: true });
for (const { file } of usable) {
    await Bun.write(join(OUTPUT, 'books', `${file.slug}.json`), toJson(file));
}
await Bun.write(join(OUTPUT, 'index.json'), toJson(index));

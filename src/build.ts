import { mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { $ } from 'bun';
import { fetchCatalog, type CatalogBook } from './catalog.ts';
import { findErrors, findRegressions } from './check.ts';
import {
    readCollection,
    readSourceChapters,
    type Collection,
} from './cnxml.ts';
import type { Chapter } from './glossary.ts';
import {
    FEEDS,
    toBookFile,
    toIndexBook,
    toJson,
    type Feed,
    type Index,
} from './output.ts';
import { readSiteChapters } from './site.ts';

const SOURCES = process.env.SOURCES_DIR ?? '.sources';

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

const books: { book: CatalogBook; chapters: Chapter[] }[] = [];
for (const book of catalog) {
    const source = sources.get(book.uuid);
    const chapters = source
        ? await readSourceChapters(source.collection, (id) =>
              Bun.file(join(source.dir, 'modules', id, 'index.cnxml')).text()
          )
        : await readSiteChapters(book.url, fetchPage);
    books.push({ book, chapters });
    const count = (feed: Feed, key: 'cards' | 'skipped') =>
        chapters.reduce((sum, { [feed]: glossary }) => {
            const value = glossary[key];
            return sum + (typeof value === 'number' ? value : value.length);
        }, 0);
    console.log(
        [
            source ? 'source ' : 'website',
            String(chapters.length).padStart(3),
            ...FEEDS.flatMap((feed) => [
                String(count(feed, 'cards')).padStart(5),
                String(count(feed, 'skipped')).padStart(4),
            ]),
            book.title,
        ].join('  ')
    );
}

const byTitle = (a: { title: string }, b: { title: string }) =>
    a.title.localeCompare(b.title, 'en');

const buildFeed = async (feed: Feed) => {
    const results = books.map(({ book, chapters }) => {
        const file = toBookFile(book, chapters, feed);
        const skipped = chapters.reduce(
            (sum, { [feed]: glossary }) => sum + glossary.skipped,
            0
        );
        return { file, entry: toIndexBook(file, skipped) };
    });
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
        `${feed}: ${index.books.length} books, ${index.books.reduce((sum, { cards }) => sum + cards, 0)} cards`
    );
    const errors = findErrors(usable.map(({ file }) => file));
    const previous = Bun.file(join(feed, 'index.json'));
    if ((await previous.exists()) && !process.env.ACCEPT_CHANGES) {
        errors.push(...findRegressions(await previous.json(), index));
    }
    return {
        feed,
        files: usable.map(({ file }) => file),
        index,
        errors: errors.map((error) => `${feed}: ${error}`),
    };
};

const feeds = await Promise.all(FEEDS.map(buildFeed));
const errors = feeds.flatMap(({ errors }) => errors);
if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
}

for (const { feed, files, index } of feeds) {
    await rm(feed, { recursive: true, force: true });
    for (const file of files) {
        await Bun.write(join(feed, 'books', `${file.slug}.json`), toJson(file));
    }
    await Bun.write(join(feed, 'index.json'), toJson(index));
}

import type { Element } from 'domhandler';
import { getElementsByTagName, nextElementSibling } from 'domutils';
import { parseDocument } from 'htmlparser2';
import { buildGlossaries, type Chapter, type Glossaries } from './glossary.ts';
import { plainText } from './text.ts';

type TocNode = {
    title: string;
    slug?: string;
    toc_type?: string;
    contents?: TocNode[];
};

export type ChapterPages = { number: number; title: string; slug: string };

const STATE = /window\.__PRELOADED_STATE__\s*=\s*(\{.*?\})\s*;?\s*<\/script>/s;

/** The chapters whose book pages include a key terms or glossary page. */
export const readChapterPages = (html: string): ChapterPages[] => {
    const state = STATE.exec(html)?.[1];
    if (!state) throw new Error('No book data in the page');
    const tree: TocNode | undefined = JSON.parse(state).content?.book?.tree;
    if (!tree) throw new Error('No table of contents in the page');

    const pages: ChapterPages[] = [];
    const walk = (node: TocNode) => {
        if (node.toc_type !== 'chapter') {
            node.contents?.forEach(walk);
            return;
        }
        const title = plainText(parseDocument(node.title));
        const [, number, name] = /^(\d+) (.+)$/.exec(title) ?? [];
        const slug = slugsOf(node).find((slug) =>
            /^\d+-(key-terms|glossary)$/.test(slug)
        );
        if (number && name && slug) {
            pages.push({ number: Number(number), title: name, slug });
        }
    };
    walk(tree);
    return pages;
};

const slugsOf = (node: TocNode): string[] => [
    ...(node.slug ? [node.slug] : []),
    ...(node.contents ?? []).flatMap(slugsOf),
];

export const readPageGlossary = (html: string): Glossaries =>
    buildGlossaries(
        getElementsByTagName('dt', parseDocument(html)).map((term) => {
            const meanings: Element[] = [];
            let next = nextElementSibling(term);
            while (next?.name === 'dd') {
                meanings.push(next);
                next = nextElementSibling(next);
            }
            return { term, meanings };
        })
    );

export const readSiteChapters = async (
    firstPage: string,
    fetchPage: (url: string) => Promise<string>
): Promise<Chapter[]> => {
    const chapters: Chapter[] = [];
    // One page at a time, to go easy on the site.
    for (const { number, title, slug } of readChapterPages(
        await fetchPage(firstPage)
    )) {
        const html = await fetchPage(new URL(slug, firstPage).href);
        chapters.push({ number, title, ...readPageGlossary(html) });
    }
    return chapters;
};

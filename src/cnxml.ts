import { isTag, type Element, type ParentNode } from 'domhandler';
import { parseDocument } from 'htmlparser2';
import {
    buildGlossaries,
    mergeGlossaries,
    type Chapter,
    type Glossaries,
} from './glossary.ts';
import { localName, plainText } from './text.ts';

const parseXml = (xml: string) => parseDocument(xml, { xmlMode: true });

const children = (node: ParentNode, name: string): Element[] =>
    node.children.filter(isTag).filter((child) => localName(child) === name);

const descendants = (node: ParentNode, name: string): Element[] =>
    node.children
        .filter(isTag)
        .flatMap((child) => [
            ...(localName(child) === name ? [child] : []),
            ...descendants(child, name),
        ]);

export const readModuleGlossary = (xml: string): Glossaries =>
    buildGlossaries(
        descendants(parseXml(xml), 'glossary')
            .flatMap((glossary) => descendants(glossary, 'definition'))
            .map((definition) => ({
                term: children(definition, 'term')[0],
                meanings: children(definition, 'meaning'),
            }))
    );

export type Collection = {
    uuid: string;
    chapters: { number: number; title: string; modules: string[] }[];
};

/** A book's chapters in order. Units only group chapters, so they're dropped. */
export const readCollection = (xml: string): Collection => {
    const collection = children(parseXml(xml), 'collection')[0];
    const metadata = collection && children(collection, 'metadata')[0];
    const content = collection && children(collection, 'content')[0];
    const uuid = metadata && children(metadata, 'uuid')[0];
    if (!content || !uuid) throw new Error('Not a book collection');

    const chapters: Collection['chapters'] = [];
    const walk = (node: Element) => {
        for (const part of children(node, 'subcollection')) {
            const inner = children(part, 'content')[0];
            if (!inner) continue;
            if (children(inner, 'subcollection').length > 0) {
                walk(inner);
                continue;
            }
            const title = children(part, 'title')[0];
            chapters.push({
                number: chapters.length + 1,
                title: title ? plainText(title) : '',
                modules: children(inner, 'module').map(
                    (module) => module.attribs.document!
                ),
            });
        }
    };
    walk(content);
    return { uuid: plainText(uuid), chapters };
};

export const readSourceChapters = async (
    { chapters }: Collection,
    readModule: (id: string) => Promise<string>
): Promise<Chapter[]> =>
    Promise.all(
        chapters.map(async ({ number, title, modules }) => ({
            number,
            title,
            ...mergeGlossaries(
                (await Promise.all(modules.map(readModule))).map(
                    readModuleGlossary
                )
            ),
        }))
    );

export type License = { name: string; url: string };

export type CatalogBook = {
    uuid: string;
    slug: string;
    title: string;
    authors: string[];
    subject: string;
    license: License;
    url: string;
};

const CATALOG_URL =
    'https://openstax.org/apps/cms/api/v2/pages/?type=books.Book&limit=250&fields=title,book_state,cnx_id,webview_rex_link,license_url,authors,book_subjects';

const LICENSES: Record<string, string> = {
    'by/4.0': 'CC BY 4.0',
    'by-nc-sa/4.0': 'CC BY-NC-SA 4.0',
};

const readLicense = (url: string): License => {
    const id = /creativecommons\.org\/licenses\/([a-z-]+\/[\d.]+)/.exec(url)?.[1];
    const name = id && LICENSES[id];
    if (!name) throw new Error(`Unknown license: ${url}`);
    return { name, url: `https://creativecommons.org/licenses/${id}/` };
};

// Quizaroni's subject IDs. The title decides where OpenStax's own subjects are
// broader than ours.
const TITLE_SUBJECTS: [RegExp, string][] = [
    [/history/i, 'history'],
    [/\blaw\b|intellectual property/i, 'law'],
    [/economics/i, 'business-economics'],
    [/statistics/i, 'math'],
];
const SUBJECTS: Record<string, string> = {
    Business: 'business-economics',
    'College Success': 'other',
    'Computer Science': 'computer-science',
    Humanities: 'arts-humanities',
    Math: 'math',
    Nursing: 'medicine-health',
    Science: 'science',
    'Social Sciences': 'social-sciences',
};

export const subjectOf = (title: string, openstaxSubjects: string[]): string =>
    TITLE_SUBJECTS.find(([pattern]) => pattern.test(title))?.[1] ??
    SUBJECTS[openstaxSubjects[0] ?? ''] ??
    'other';

type CatalogItem = {
    title: string;
    book_state: string;
    cnx_id: string;
    webview_rex_link: string | null;
    license_url: string;
    meta: { locale: string };
    authors: { value: { name: string } }[];
    book_subjects: { subject_name: string }[];
};

export const readCatalog = (items: CatalogItem[]): CatalogBook[] =>
    items
        .filter(
            (item) =>
                item.book_state === 'live' &&
                item.meta.locale === 'en' &&
                item.webview_rex_link
        )
        .map((item) => ({
            uuid: item.cnx_id,
            slug: /\/books\/([^/]+)\//.exec(item.webview_rex_link!)?.[1] ?? '',
            title: item.title.trim(),
            authors: item.authors.map(({ value }) => value.name.trim()),
            subject: subjectOf(
                item.title,
                item.book_subjects.map(({ subject_name }) => subject_name)
            ),
            license: readLicense(item.license_url),
            url: item.webview_rex_link!,
        }));

export const fetchCatalog = async (
    fetchPage: (url: string) => Promise<string>
): Promise<CatalogBook[]> => {
    const { items, meta } = JSON.parse(await fetchPage(CATALOG_URL));
    if (items.length !== meta.total_count) {
        throw new Error(`Got ${items.length} of ${meta.total_count} books`);
    }
    return readCatalog(items);
};

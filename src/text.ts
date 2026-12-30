import { isDocument, isTag, isText, type AnyNode, type Element } from 'domhandler';
import { plainMath } from './math.ts';

/** The card can't be shown as plain text without changing what it says. */
export class NotPlainText extends Error {}

const SUPERSCRIPT: Record<string, string> = Object.fromEntries(
    [
        ...zip('0123456789+-−–=()', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁻⁼⁽⁾'),
        ...zip('abcdefghijklmnoprstuvwxyz', 'ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ'),
    ]
);
const SUBSCRIPT: Record<string, string> = Object.fromEntries(
    [
        ...zip('0123456789+-−–=()', '₀₁₂₃₄₅₆₇₈₉₊₋₋₋₌₍₎'),
        ...zip('aehijklmnoprstuvx', 'ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ'),
    ]
);
// These read the same on the line.
const PLAIN_SUPERSCRIPT = /^(st|nd|rd|th|®|™|°)$/;

function zip(from: string, to: string): [string, string][] {
    const target = [...to];
    return [...from].map((char, i) => [char, target[i]!]);
}

const shift = (text: string, table: Record<string, string>): string =>
    [...text.replace(/\s+/g, '')]
        .map((char) => {
            const shifted = table[char];
            if (!shifted) throw new NotPlainText('sub or superscript');
            return shifted;
        })
        .join('');

export const shiftUp = (text: string) => shift(text, SUPERSCRIPT);
export const shiftDown = (text: string) => shift(text, SUBSCRIPT);

export const localName = (element: Element): string =>
    element.name.split(':').at(-1)!.toLowerCase();

/** Some formulas in the books have no space between them and a word. */
const apart = ({ prev, next }: Element, text: string): string =>
    [
        prev && isText(prev) && /[\p{L}\d]$/u.test(prev.data) ? ' ' : '',
        text,
        next && isText(next) && /^(?!(st|nd|rd|th)\b)[\p{L}\d]/u.test(next.data)
            ? ' '
            : '',
    ].join('');

const render = (node: AnyNode): string => {
    if (isText(node)) return node.data;
    if (isDocument(node)) return node.children.map(render).join('');
    if (!isTag(node)) return '';
    const inner = () => node.children.map(render).join('');
    if ('data-math' in node.attribs) throw new NotPlainText('math');
    switch (localName(node)) {
        case 'math':
            return apart(node, plainMath(node));
        case 'media':
        case 'image':
        case 'img':
        case 'table':
            throw new NotPlainText('media');
        case 'sup': {
            const text = inner().trim();
            return PLAIN_SUPERSCRIPT.test(text) ? text : shiftUp(text);
        }
        case 'sub':
            return shiftDown(inner());
        // CNXML writes "Figure 4.2" as an empty link and numbers it later.
        case 'link': {
            const text = inner();
            if (!text.trim()) throw new NotPlainText('cross-reference');
            return text;
        }
        case 'footnote':
        case 'script':
        case 'style':
            return '';
        case 'list':
        case 'ul':
        case 'ol':
            return ` ${node.children
                .map((child) => render(child).trim())
                .filter(Boolean)
                .join('; ')} `;
        case 'para':
        case 'p':
        case 'div':
        case 'newline':
        case 'br':
            return ` ${inner()} `;
        default:
            return inner();
    }
};

/** One line of text. Throws NotPlainText when the content needs more. */
export const plainText = (node: AnyNode): string =>
    render(node).normalize('NFC').replace(/\s+/g, ' ').trim();

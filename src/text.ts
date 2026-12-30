import { isDocument, isTag, isText, type AnyNode, type Element } from 'domhandler';
import { latexMath, latexScript } from './latex.ts';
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

// Marks where the space that follows must go.
const NO_SPACE = '\uE000';

/** A formula and the space, or lack of it, between it and its neighbours. */
const apart = ({ prev, next }: Element, text: string): string => {
    const before = prev && isText(prev) ? prev.data : '';
    const after = next && isText(next) ? next.data : '';
    if (text.endsWith('−')) {
        // The hyphen of "y-axis", caught in the formula.
        if (!/^\s*\p{L}/u.test(after)) throw new NotPlainText('loose sign');
        return apartBefore(before) + text.replace(/ ?−$/, `-${NO_SPACE}`);
    }
    const isSuffix = /^(st|nd|rd|th|s)\b/.test(after);
    const isWord = !isSuffix && /^[\p{L}\d]/u.test(after);
    const isFormula = next && isTag(next) && localName(next) === 'math';
    return apartBefore(before) + text + (isWord || isFormula ? ' ' : '');
};
const apartBefore = (before: string) =>
    /[\p{L}\d]$/u.test(before) ? ' ' : '';

type Style = {
    math: (element: Element) => string;
    script: (text: string, isUp: boolean) => string;
};

const PLAIN: Style = {
    math: (element) => plainMath(element),
    script: (text, isUp) => (isUp ? shiftUp : shiftDown)(text),
};

/** Keeps to plain text where it can. */
const orElse =
    <T extends unknown[]>(
        first: (...args: T) => string,
        second: (...args: T) => string
    ) =>
    (...args: T): string => {
        try {
            return first(...args);
        } catch (error) {
            if (!(error instanceof NotPlainText)) throw error;
            return second(...args);
        }
    };

const WITH_LATEX: Style = {
    math: orElse(PLAIN.math, (element) => latexMath(element)),
    script: orElse(PLAIN.script, (text, isUp) => latexScript(text, isUp)),
};

const render = (node: AnyNode, style: Style): string => {
    if (isText(node)) return node.data;
    if (isDocument(node)) return node.children.map((child) => render(child, style)).join('');
    if (!isTag(node)) return '';
    const inner = () =>
        node.children.map((child) => render(child, style)).join('');
    if ('data-math' in node.attribs) throw new NotPlainText('math');
    switch (localName(node)) {
        case 'math':
            return apart(node, style.math(node));
        case 'media':
        case 'image':
        case 'img':
        case 'table':
            throw new NotPlainText('media');
        case 'sup': {
            const text = inner().trim();
            return PLAIN_SUPERSCRIPT.test(text)
                ? text
                : style.script(text, true);
        }
        case 'sub':
            return style.script(inner(), false);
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
                .map((child) => render(child, style).trim())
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
export const plainText = (
    node: AnyNode,
    style: Style = PLAIN
): string =>
    render(node, style)
        .normalize('NFC')
        .replace(/\uE000\s*/g, '')
        .replace(/\s+/g, ' ')
        .trim();

/** Like plainText, but with LaTeX for the formulas that need more. */
export const mathText = (node: AnyNode): string => plainText(node, WITH_LATEX);

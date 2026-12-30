import { describe, expect, test } from 'bun:test';
import { parseDocument } from 'htmlparser2';
import { mathText, NotPlainText } from '../src/text.ts';

const show = (content: string, attributes = '') =>
    mathText(
        parseDocument(`<m:math${attributes}>${content}</m:math>`, {
            xmlMode: true,
        })
    );
const tag =
    (name: string, attributes = '') =>
    (...content: string[]) =>
        `<m:${name}${attributes}>${content.join('')}</m:${name}>`;
const [i, n, o, t, row, frac, sup, sub] = [
    'mi',
    'mn',
    'mo',
    'mtext',
    'mrow',
    'mfrac',
    'msup',
    'msub',
].map((name) => tag(name)) as [
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
];
const half = frac(n('1'), n('2'));
const bold = ' mathvariant="bold"';

describe('formulas that need LaTeX', () => {
    test.each([
        ['x²', sup(i('x'), n('2'))],
        ['\\(\\frac{1}{2}\\)', half],
        ['\\(\\sqrt[3]{x}\\)', tag('mroot')(i('x'), n('3'))],
        ['\\(\\sqrt{x+1}\\)', tag('msqrt')(i('x'), o('+'), n('1'))],
        ['\\(\\textbf{v}\\)', tag('mstyle', bold)(t('v'))],
        ['\\(\\mathbf{v}\\)', tag('mi', bold)('v')],
        ['\\(\\overline{x}\\)', tag('mover', ' accent="true"')(i('x'), o('¯'))],
        ['\\(\\overline{x}\\)', tag('mover')(i('x'), o('–'))],
        ['\\(\\overrightarrow{p}\\)', tag('mover')(i('p'), o('→'))],
        [
            '\\(\\sum\\limits_{i=1}^{n}x_{i}\\)',
            tag('munderover')(o('∑'), row(i('i'), o('='), n('1')), i('n')) +
                sub(i('x'), i('i')),
        ],
        [
            '\\(\\lim\\limits_{x\\to a}\\frac{1}{x}\\)',
            tag('munder')(i('lim'), row(i('x'), o('→'), i('a'))) +
                frac(n('1'), i('x')),
        ],
        ['\\(\\frac{1,000}{2}\\)'.replace(',', '{,}'), frac(n('1,000'), n('2'))],
        [
            '\\(\\left(\\frac{1}{2}\\right)\\)',
            tag('mfenced')(half),
        ],
        ['\\(\\left(\\frac{1}{2}\\right)\\)', o('(') + half + o(')')],
        ['\\(\\{\\frac{1}{2}\\}\\)', o('{') + half + o('}')],
        ['\\(\\frac{100\\%}{2}\\)', frac(row(n('100'), o('%')), n('2'))],
        [
            '\\(\\operatorname*{lím}\\limits_{x\\to a}\\frac{1}{2}\\)',
            tag('munder')(t('lím'), row(i('x'), o('→'), i('a'))) + half,
        ],
        ['\\(\\frac{1}{2}\\text{ and }\\frac{1}{2}\\)', half + t('and') + half],
        ['\\(\\ln \\frac{1}{2}\\)', t('ln') + half],
        ["\\(\\frac{\\text{u}'}{2}\\)", frac(row(t('u'), o('′')), n('2'))],
        // An invisible exponent, which holds only a zero-width space.
        ['\\(\\int \\frac{1}{2}\\)', sup(o('∫'), t('\u200b')) + half],
        [
            '\\[f=\\left\\{ \\begin{array}{ll} x & \\text{if }x \\\\ 0 & \\text{else} \\end{array} \\right.\\]',
            i('f') +
                o('=') +
                o('{') +
                tag('mtable')(
                    tag('mtr')(tag('mtd')(i('x')), tag('mtd')(t('if '), i('x'))),
                    tag('mtr')(tag('mtd')(n('0')), tag('mtd')(t('else')))
                ),
        ],
    ])('%s', (expected, content) => {
        expect(show(content)).toBe(expected);
    });

    test.each([
        ['\\(\\boldsymbol{ω}\\)', tag('mi', bold)('ω')],
        ['\\(\\mathbf{AB}\\)', tag('mi', bold)('AB')],
        ['\\(\\mathbb{R}\\)', tag('mi', ' mathvariant="double-struck"')('R')],
        [
            '\\(\\genfrac{}{}{0pt}{}{n}{k}\\)',
            tag('mfrac', ' linethickness="0pt"')(i('n'), i('k')),
        ],
        ['\\(\\sqrt[{[n]}]{x}\\)', tag('mroot')(i('x'), row(o('['), i('n'), o(']')))],
        ['\\(kΔ\\frac{1}{2}\\)', i('k') + n('Δ') + half],
        ['\\(1s^{2}2s^{1}\\)', n('1') + sup(i('s'), n('2')) + n('2') + sup(i('s'), n('1'))],
    ])('keeps the meaning of %s', (expected, content) => {
        expect(show(content)).toBe(expected);
    });

    test('shows a script Unicode lacks', () => {
        const read = (xml: string) =>
            mathText(parseDocument(`<p>${xml}</p>`, { xmlMode: true }));
        expect(read('z<sub>Q</sub> is')).toBe('z\\({}_{\\text{Q}}\\) is');
        expect(read('z<sub>2</sub>')).toBe('z₂');
    });

    test('puts a block formula on its own line', () => {
        expect(show(half, ' display="block"')).toBe('\\[\\frac{1}{2}\\]');
    });

    test('ignores other notations of the same formula', () => {
        expect(
            show(
                tag('semantics')(half, tag('annotation')('\\tfrac{1}{2} mistake'))
            )
        ).toBe('\\(\\frac{1}{2}\\)');
    });

    test('keeps words apart from a formula', () => {
        expect(
            mathText(
                parseDocument(`is<m:math>${half}</m:math>of it`, {
                    xmlMode: true,
                })
            )
        ).toBe('is \\(\\frac{1}{2}\\) of it');
    });

    test.each([
        ['a line break', half + tag('mspace', ' linebreak="newline"')() + n('3')],
        ['a lost exponent', half + o('+') + i('x') + n('2')],
        ['a split number', half + o('+') + n('10') + n('6')],
        ['two equals signs', half + o('=') + o('=') + i('y')],
        ['a double-struck x', tag('mi', ' mathvariant="double-struck"')('x')],
        ['a bold function name', tag('mi', bold)('det') + half],
        ['a bold function', tag('mstyle', bold)(i('det'), half)],
        [
            'a line inside a matrix',
            tag('mtable', ' columnlines="none solid"')(
                tag('mtr')(tag('mtd')(n('1')), tag('mtd')(n('2')))
            ),
        ],
        ['an unknown element', tag('menclose')(i('x'))],
        ['an unknown sign', frac(o('☃'), n('2'))],
        ['a missing part', frac(n('1'))],
        ['an empty part', frac(n('1'), row())],
        ['an unknown font', tag('mi', ' mathvariant="fraktur"')('g')],
        ['an empty formula with a style', tag('mstyle', bold)()+tag('mphantom')(i('x'))],
    ])('refuses %s', (_, content) => {
        expect(() => show(content)).toThrow(NotPlainText);
    });
});

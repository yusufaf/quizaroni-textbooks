import { describe, expect, test } from 'bun:test';
import { parseDocument } from 'htmlparser2';
import { NotPlainText, plainText } from '../src/text.ts';

const math = (content: string) =>
    plainText(parseDocument(`<m:math>${content}</m:math>`, { xmlMode: true }));
const tag = (name: string) => (content: string) =>
    `<m:${name}>${content}</m:${name}>`;
const [i, n, o, t, row] = ['mi', 'mn', 'mo', 'mtext', 'mrow'].map(tag) as [
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
    ReturnType<typeof tag>,
];
const sup = (base: string, up: string) => tag('msup')(base + up);
const sub = (base: string, down: string) => tag('msub')(base + down);
const gap = '<m:mspace width="0.2em"/>';

describe('simple math', () => {
    test.each([
        ['a + b = b + a', i('a') + o('+') + i('b') + o('=') + i('b') + o('+') + i('a')],
        ['f(−x)', i('f') + o('(') + o('−') + i('x') + o(')')],
        ['a = −b', i('a') + o('=') + row(o('-') + i('b'))],
        ['x² − 1', sup(i('x'), n('2')) + o('−') + n('1')],
        ['x₁, x₂', sub(i('x'), n('1')) + o(',') + sub(i('x'), n('2'))],
        ['x₁²', sup(sub(i('x'), n('1')), n('2'))],
        ['10⁻¹⁹', sup(n('10'), row(o('−') + n('19')))],
        ['90°', sup(n('90'), o('∘'))],
        ['(a + b)²', sup(row(o('(') + i('a') + o('+') + i('b') + o(')')), n('2'))],
        ['A sin(Bx − C)', i('A') + i('sin') + o('(') + i('B') + i('x') + o('−') + i('C') + o(')')],
        ['a cos θ', i('a') + gap + i('cos') + gap + i('θ')],
        ['cos⁻¹ x', sup(i('cos'), row(o('−') + n('1'))) + i('x')],
        ['sin(x)', i('sin') + o('\u2061') + o('(') + i('x') + o(')')],
        ['|−x| − 1', o('|') + o('−') + i('x') + o('|') + o('−') + n('1')],
        ['{x|x > 0}', o('{') + i('x') + o('|') + i('x') + o('&gt;') + n('0') + o('}')],
        ['0 if x < 0', n('0') + t(' if ') + i('x') + o('&lt;') + n('0')],
        ['xₙ₋₁', sub(i('x'), row(i('n') + o('–') + n('1')))],
        ['a ≠ 0.', i('a') + o('≠') + n('0.')],
        ['θ = 45°', i('θ') + o('=') + n('45°')],
        ['x ∈ ℝ³', i('x') + o('∈') + sup(o('ℝ'), n('3'))],
        ['y = log x', i('y') + o('=') + t('log') + i('x')],
        ['HCO₃⁻', sup(sub(t('HCO'), n('3')), o('−'))],
        ['|A| < B, |A| > B or |A| = B', o('|') + i('A') + o('|') + o('&lt;') + t('B,') + o('|') + i('A') + o('|') + o('&gt;') + i('B') + t('or') + o('|') + i('A') + o('|') + o('=') + i('B')],
        ['B, |A|', i('B') + o(',') + gap + o('|') + i('A') + o('|')],
        ['v ≪ c', i('v') + t('&lt;&lt;') + i('c')],
        ['a ≫ b', i('a') + o('&gt;') + gap + o('&gt;') + i('b')],
        ['x ≠ 2', i('x') + o('!=') + n('2')],
        ['0.74 μm', n('0') + o('.') + n('74') + gap + t('μm')],
        ['1, 200', n('1') + o(',') + gap + n('200')],
        ['x = 1 or −1', i('x') + o('=') + n('1') + t(' or ') + o('−') + n('1')],
        ['x and y', i('x') + t('and') + i('y')],
    ])('writes %s', (expected, content) => {
        expect(math(content)).toBe(expected);
    });

    test('keeps a formula apart from the words around it', () => {
        const text = (xml: string) =>
            plainText(parseDocument(`<p>${xml}</p>`, { xmlMode: true }));
        const x = `<m:math>${i('n')}</m:math>`;
        expect(text(`in${x}parts`)).toBe('in n parts');
        expect(text(`the ${x}th (${x})`)).toBe('the nth (n)');
        expect(text(`two ${x}s`)).toBe('two ns');
        expect(text(x + x)).toBe('n n');
    });

    test('keeps a hyphen that was put in the formula', () => {
        const text = (xml: string) =>
            plainText(parseDocument(`<p>${xml}</p>`, { xmlMode: true }));
        const y = `<m:math>${i('y')}${t('-')}</m:math>`;
        expect(text(`the ${y} axis`)).toBe('the y-axis');
        expect(text(`the ${y}value`)).toBe('the y-value');
    });

    test('reads only the first notation', () => {
        expect(
            math(tag('semantics')(row(i('x')) + tag('annotation-xml')(i('y'))))
        ).toBe('x');
    });

    test.each([
        ['a fraction', tag('mfrac')(i('a') + i('b'))],
        ['a root', tag('msqrt')(i('a'))],
        ['a sum', o('∑') + i('a')],
        ['a bold vector', '<m:mi mathvariant="bold">v</m:mi>'],
        ['a bold style', `<m:mstyle mathvariant="bold">${i('v')}</m:mstyle>`],
        ['a script in a script', sup(i('e'), sup(i('x'), n('2')))],
        ['a script on a bare group', sup(row(i('a') + o('+') + i('b')), n('2'))],
        ['a fraction in a script', sup(i('x'), row(n('1') + o('/') + n('2')))],
        ['a number after a value', i('x') + n('2')],
        ['a power after a number', n('2') + sup(n('10'), n('3'))],
        ['a number as text after a value', i('x') + t('2')],
        ['a number split at its comma', n('1') + o(',') + n('000')],
        ['words in a script', sup(i('x'), i('a') + t(' or ') + i('b'))],
        ['two relations in a row', i('x') + o('=') + o('=') + i('y')],
        ['a sign with nothing after it', i('x') + o('−')],
        ['two numbers in a row', n('1') + n('2')],
        ['a hyphen before a degree sign', n('1') + o('-') + t('°C')],
        ['an unknown operator', o('⊛') + i('x')],
    ])('refuses %s', (_, content) => {
        expect(() => math(content)).toThrow(NotPlainText);
    });
});

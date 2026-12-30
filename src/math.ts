import { isTag, isText, type Element } from 'domhandler';
import { localName, NotPlainText, shiftDown, shiftUp } from './text.ts';

type Token = {
    kind:
        | 'operand'
        | 'number'
        | 'function'
        | 'word'
        | 'relation'
        | 'binary'
        | 'sign'
        | 'tight'
        | 'comma'
        | 'open'
        | 'close'
        | 'space'
        | 'gap';
    text: string;
};

const RELATIONS = new Set('=≠<>≤≥≪≫≈≡≅∼~∝∈∉⊂⊆→⇒⇔↔⟶');
const SIGNS = new Set('+−±∓');
const BINARY = new Set('×÷∪∩∧∨');
const TIGHT = new Set('⋅·∘/!%:');
const OPERANDS = new Set('∞…°′″∅∇∂ΔΩℝ');
const OPEN = new Set('([{〈⟨');
const CLOSE = new Set(')]}〉⟩');
const BARS = new Set('|∣‖');
const FUNCTION =
    /^(a?(sin|cos|tan|cot|sec|csc)h?|arc(sin|cos|tan|cot|sec|csc)|log|ln|exp|lim|max|min|det)$/;
const JOINING = /^(and|or|if|to|then|is)$/;
// A script of only these is already raised.
const RAISED = /^[°′″]+$/;

const textOf = (element: Element): string =>
    element.children
        .map((child) => {
            if (isText(child)) return child.data;
            if (isTag(child)) throw new NotPlainText(localName(child));
            return '';
        })
        .join('')
        .replace(/\s+/g, ' ');

const refuseFont = ({ attribs }: Element) => {
    // Bold marks a vector and double-struck a number set, so it has meaning.
    const { mathvariant = 'normal', fontweight = 'normal' } = attribs;
    if (!/^(normal|italic)$/.test(mathvariant) || fontweight !== 'normal') {
        throw new NotPlainText('math font');
    }
};

const operator = (raw: string): Token[] => {
    const text = raw
        .trim()
        .replace(/[-–]/g, '−')
        .replace(/∕/g, '/')
        .replace(/!=/g, '≠')
        .replace(/\.\.\.|⋯/g, '…')
        // Function application and invisible times.
        .replace(/[\u2061\u2062]/g, '');
    return [...text].flatMap((char): Token[] => {
        if (/\s/.test(char)) return [];
        if (RELATIONS.has(char)) return [{ kind: 'relation', text: char }];
        if (SIGNS.has(char)) return [{ kind: 'sign', text: char }];
        if (BINARY.has(char)) return [{ kind: 'binary', text: char }];
        if (TIGHT.has(char)) return [{ kind: 'tight', text: char }];
        if (OPERANDS.has(char)) return [{ kind: 'operand', text: char }];
        if (OPEN.has(char) || BARS.has(char)) {
            return [{ kind: 'open', text: char }];
        }
        if (CLOSE.has(char)) return [{ kind: 'close', text: char }];
        if (char === ',' || char === ';') return [{ kind: 'comma', text: char }];
        if (char === '.') return [{ kind: 'close', text: char }];
        throw new NotPlainText(`math operator ${char}`);
    });
};

const words = (raw: string): Token[] => {
    const text = raw.trim();
    const space: Token[] = [{ kind: 'space', text: ' ' }];
    if (!text) return raw ? space : [];
    const kind = FUNCTION.test(text)
        ? 'function'
        : /\p{L}{2}/u.test(text)
          ? 'word'
          : 'operand';
    const inner: Token[] = /[\p{L}\d]/u.test(text)
        ? [{ kind, text }]
        : operator(text);
    return [
        ...(raw.startsWith(' ') ? space : []),
        ...inner,
        ...(raw.endsWith(' ') ? space : []),
    ];
};

const script = (element: Element, up: boolean): Token[] => {
    const [base, raised, ...rest] = element.children.filter(isTag);
    if (!base || !raised || rest.length > 0) throw new NotPlainText('script');
    const tokens = read(base);
    const last = tokens.at(-1);
    const isGroup =
        tokens[0]?.kind === 'open' &&
        last?.kind === 'close' &&
        tokens.slice(1, -1).every(({ kind }) => !/open|close/.test(kind));
    // On one line the script would belong to the last symbol only.
    if (!last || !(tokens.length === 1 || isGroup)) {
        throw new NotPlainText('script on a group');
    }
    if (!/^(operand|number|function|word|close)$/.test(last.kind)) {
        throw new NotPlainText('script without a base');
    }
    const text = join(read(raised)).replace(/∘/g, '°');
    if (!text) throw new NotPlainText('empty script');
    // Scripts lose their spaces, and words would run together.
    if (/[\p{L}\d] [\p{L}\d]/u.test(text)) throw new NotPlainText('words');
    const moved =
        up && RAISED.test(text) ? text : (up ? shiftUp : shiftDown)(text);
    return [
        ...tokens.slice(0, -1),
        {
            kind: last.kind === 'number' ? 'operand' : last.kind,
            text: last.text + moved,
        },
    ];
};

const read = (element: Element): Token[] => {
    refuseFont(element);
    switch (localName(element)) {
        case 'math':
        case 'mrow':
        case 'mstyle':
            return element.children.flatMap((child) => {
                if (isTag(child)) return read(child);
                if (isText(child) && child.data.trim()) {
                    throw new NotPlainText('loose text in math');
                }
                return [];
            });
        // The rest are other notations of the same formula.
        case 'semantics': {
            const first = element.children.find(isTag);
            return first ? read(first) : [];
        }
        case 'mi': {
            const text = textOf(element).trim();
            if (!text) return [];
            if (FUNCTION.test(text)) return [{ kind: 'function', text }];
            if (/^\p{L}{3,}$/u.test(text)) return [{ kind: 'word', text }];
            if (/^[\p{L}\d]+[′″]*$/u.test(text)) {
                return [{ kind: 'operand', text }];
            }
            return operator(text);
        }
        case 'mn': {
            const [, sign, digits, end] =
                /^([-–−]?)([\d.,]*\d)([.°]?)$/.exec(
                    textOf(element).trim()
                ) ?? [];
            if (!digits) throw new NotPlainText('math number');
            return [
                ...(sign ? operator(sign) : []),
                { kind: 'number', text: digits },
                ...(end ? operator(end) : []),
            ];
        }
        case 'mo': {
            const text = textOf(element).trim();
            if (FUNCTION.test(text)) return [{ kind: 'function', text }];
            return operator(text);
        }
        case 'mtext':
            return words(textOf(element));
        case 'mspace': {
            const width = parseFloat(element.attribs.width ?? '0');
            return width > 0 ? [{ kind: 'gap', text: ' ' }] : [];
        }
        case 'msup':
            return script(element, true);
        case 'msub':
            return script(element, false);
        default:
            throw new NotPlainText(localName(element));
    }
};

const isValue = (kind: Token['kind'] | undefined) =>
    kind === 'operand' ||
    kind === 'number' ||
    kind === 'close' ||
    kind === 'word';

const refuseLooseNumber = ({ text }: Token, tokens: Token[]) => {
    const [twoBack, before] = [tokens.at(-2), tokens.at(-1)];
    const follows = twoBack?.kind === 'number' ? before?.text : undefined;
    // "0", "." and "74" are one number.
    if (follows === '.') return;
    // So are "1", "," and "000", unlike a list.
    const isSplit =
        follows === ',' &&
        /^[1-9]\d{0,2}$/.test(twoBack?.text ?? '') &&
        /^\d{3}$/.test(text);
    // "x 2" is more likely a lost exponent than a product.
    if (isSplit || (isValue(before?.kind) && before?.kind !== 'word')) {
        throw new NotPlainText('number after a value');
    }
};

/** Pairs up bars, and tells `a − b` from `−b`. */
const resolve = (tokens: Token[]): Token[] => {
    const resolved: Token[] = [];
    let openBars = 0;
    for (const token of tokens) {
        const solid = resolved.filter(
            ({ kind }) => kind !== 'space' && kind !== 'gap'
        );
        const before = solid.at(-1);
        const last = JOINING.test(before?.text ?? '')
            ? undefined
            : before?.kind;
        if (BARS.has(token.text)) {
            const closes = openBars > 0;
            openBars += closes ? -1 : 1;
            resolved.push({ ...token, kind: closes ? 'close' : 'open' });
        } else if (token.kind === 'sign') {
            resolved.push({ ...token, kind: isValue(last) ? 'binary' : 'sign' });
        } else if (/^[°′″]/.test(token.text) && last && !isValue(last)) {
            // "1-°C" has a hyphen, not a minus.
            throw new NotPlainText('mark without a value');
        } else if (token.kind === 'relation' && last === 'relation') {
            const pair = `${before?.text}${token.text}`;
            if (pair !== '<<' && pair !== '>>') {
                throw new NotPlainText('two relations');
            }
            resolved.splice(resolved.lastIndexOf(before!), Infinity, {
                kind: 'relation',
                text: pair === '<<' ? '≪' : '≫',
            });
        } else {
            if (/^\d/.test(token.text)) refuseLooseNumber(token, resolved);
            resolved.push(token);
        }
    }
    return resolved;
};

const needsSpace = (before: Token, after: Token, gap: boolean): boolean => {
    if (before.kind === 'space' || after.kind === 'space') return true;
    if (after.kind === 'comma' || after.kind === 'close') return false;
    if (before.kind === 'comma' || /[,;×]$/.test(before.text)) return true;
    if ((before.kind === 'word' || gap) && BARS.has(after.text)) {
        return before.kind !== 'open' && before.kind !== 'sign';
    }
    if (before.kind === 'relation' || after.kind === 'relation') return true;
    if (before.kind === 'binary' || after.kind === 'binary') return true;
    if (before.kind === 'open' || before.kind === 'sign') return false;
    if (before.kind === 'tight' || after.kind === 'tight') return false;
    if (after.kind === 'open') return false;
    return (
        gap ||
        [before.kind, after.kind].some(
            (kind) => kind === 'function' || kind === 'word'
        )
    );
};

const join = (tokens: Token[]): string => {
    let text = '';
    let before: Token | undefined;
    let gap = false;
    for (const token of resolve(tokens)) {
        if (token.kind === 'gap') {
            gap = true;
            continue;
        }
        if (before && needsSpace(before, token, gap)) text += ' ';
        if (token.kind !== 'space') text += token.text;
        before = token;
        gap = false;
    }
    return text.replace(/ +/g, ' ');
};

/** A formula that reads the same on one line. Throws NotPlainText if not. */
export const plainMath = (math: Element): string => join(read(math));

import { isTag, isText, type Element } from 'domhandler';
import { getElementsByTagName } from 'domutils';
import { parseDocument } from 'htmlparser2';
import katex from 'katex';
import { localName, NotPlainText } from './text.ts';

const SYMBOLS: Record<string, string> = {
    '−': '-', '–': '-', '±': '\\pm', '∓': '\\mp', '×': '\\times',
    '÷': '\\div', '⋅': '\\cdot', '·': '\\cdot', '∘': '\\circ', '∕': '/',
    '≠': '\\ne', '≤': '\\le', '≥': '\\ge', '≪': '\\ll', '≫': '\\gg',
    '≈': '\\approx', '≡': '\\equiv', '≅': '\\cong', '∼': '\\sim',
    '~': '\\sim', '∙': '\\cdot', '\u2329': '\\langle', '\u232a': '\\rangle',
    '∝': '\\propto', '∈': '\\in', '∉': '\\notin',
    '⊂': '\\subset', '⊆': '\\subseteq', '∪': '\\cup', '∩': '\\cap',
    '∧': '\\wedge', '∨': '\\vee', '→': '\\to', '⟶': '\\longrightarrow',
    '⇒': '\\Rightarrow', '⇔': '\\Leftrightarrow', '↔': '\\leftrightarrow',
    '⇌': '\\rightleftharpoons', '∞': '\\infty', '…': '\\dots',
    '⋯': '\\cdots', '⋮': '\\vdots', '⋱': '\\ddots', '°': '°',
    '′': "'", '″': "''", '∅': '\\varnothing', '∇': '\\nabla',
    '∂': '\\partial', 'ℝ': '\\mathbb{R}', 'ℏ': '\\hbar', 'ℓ': '\\ell',
    '∑': '\\sum', '∏': '\\prod', '∫': '\\int', '∬': '\\iint',
    '∭': '\\iiint', '∮': '\\oint', '⟨': '\\langle', '⟩': '\\rangle',
    '〈': '\\langle', '〉': '\\rangle', '|': '|', '∣': '|', '‖': '\\|',
    '∥': '\\parallel', '⊥': '\\perp', '{': '\\{', '}': '\\}', '%': '\\%',
    '$': '\\$', '&': '\\&', '#': '\\#', _: '\\_',
};
const PLAIN = /^[\p{Script=Latin}\p{Script=Greek}\d+\-=<>()[\]/!:;,.*'?]$/u;
const FUNCTIONS = new Set(
    'sin cos tan cot sec csc sinh cosh tanh coth arcsin arccos arctan log ln exp lim max min det'.split(' ')
);
const ACCENTS: Record<string, string> = {
    '→': '\\overrightarrow', '⃗': '\\overrightarrow', '^': '\\widehat',
    '̂': '\\widehat', 'ˆ': '\\widehat', '¯': '\\overline', '‾': '\\overline',
    '―': '\\overline', '_': '\\overline', '−': '\\overline',
    '–': '\\overline', '—': '\\overline', '˙': '\\dot', '¨': '\\ddot',
    '~': '\\widetilde', '˜': '\\widetilde', '⏞': '\\overbrace',
};
const LARGE = /^\\(sum|prod|i*int|oint|lim|max|min|operatorname\*\{\p{L}+\})$/u;
// Spanish and Portuguese names of functions, which LaTeX lacks.
const NAMED = /^(sen|tg|lím|máx|mín)$/;
const JOINING = /^(and|or|if|for|to|y|o|si|e|ou)$/;

const functionName = (text: string): string | undefined => {
    if (FUNCTIONS.has(text)) return `\\${text} `;
    if (!NAMED.test(text)) return undefined;
    return `\\operatorname${/^[lm]/.test(text) ? '*' : ''}{${text}}`;
};

const refuse = (why: string): never => {
    throw new NotPlainText(why);
};

/** Renders with the app's options, so a formula it would refuse never gets there. */
const toHtml = (tex: string, output: 'html' | 'mathml'): string => {
    try {
        return katex.renderToString(tex, {
            trust: false,
            throwOnError: true,
            strict: 'ignore',
            maxExpand: 100,
            maxSize: 10,
            output,
        });
    } catch (error) {
        return refuse(`KaTeX: ${error instanceof Error ? error.message : error}`);
    }
};

const textOf = (element: Element): string =>
    element.children
        .map((child) =>
            isText(child)
                ? child.data
                : isTag(child)
                  ? refuse(`${localName(child)} in text`)
                  : ''
        )
        .join('')
        .replace(/\s+/g, ' ');

const symbols = (text: string): string =>
    [...text.replace(/[\u2061-\u2064\u200b\ufeff]/g, '')]
        .map((char) => {
            if (/\s/.test(char)) return '\\;';
            const symbol = SYMBOLS[char];
            if (symbol) return /^\\[a-zA-Z]+$/.test(symbol) ? `${symbol} ` : symbol;
            return PLAIN.test(char) ? char : refuse(`math symbol ${char}`);
        })
        .join('');

const words = (text: string): string => {
    if (!text.trim()) return text ? '\\;' : '';
    const name = functionName(text.trim());
    if (name) return name;
    if (text.length > 1 && JOINING.test(text)) return `\\text{ ${text} }`;
    // Symbols in running text, such as an arrow, only exist in math.
    return /^[\p{Script=Latin}\d\s.,;:()'’!?/–=+-]+$/u.test(text)
        ? `\\text{${text}}`
        : symbols(text);
};

const children = (element: Element): Element[] => element.children.filter(isTag);

// These say something that the signs alone don't.
const LAYOUT = /^(columnspan|rowspan|columnlines|rowlines|frame|linebreak)$/;
const PLAIN_LAYOUT = /^(1|none|auto|nobreak|goodbreak|badbreak|(none\s*)+)$/;
const refuseLayout = ({ attribs }: Element) => {
    for (const [name, value] of Object.entries(attribs)) {
        if (LAYOUT.test(name) && !PLAIN_LAYOUT.test(value.trim())) refuse(name);
    }
};

/** "x 2" and "10 6" have probably lost an exponent. */
const refuseLooseNumber = (element: Element) => {
    const parts = children(element);
    parts.forEach((part, i) => {
        const before = parts[i - 1];
        // The books also write a Δ as a number.
        if (!before || localName(part) !== 'mn' || !/\d/.test(textOf(part))) {
            return;
        }
        const isLetter =
            localName(before) === 'mi' && /^\s*\p{Ll}\s*$/u.test(textOf(before));
        if (isLetter || (localName(before) === 'mn' && /\d/.test(textOf(before)))) {
            refuse('loose number');
        };
    });
};

const all = (element: Element): string => {
    refuseLooseNumber(element);
    return element.children
        .map((child) => {
            if (isTag(child)) return write(child);
            if (isText(child) && child.data.trim()) refuse('loose text in math');
            return '';
        })
        .join('');
};

const parts = (element: Element, count: number): string[] => {
    const found = children(element);
    if (found.length !== count) refuse(`${localName(element)} parts`);
    return found.map((part) => write(part).trim());
};
const filled = (text: string | undefined) => text || refuse('empty part');

/** Bold marks vectors, and KaTeX leaves it out for some letters. */
const bold = (text: string, isItalic: boolean): string => {
    if (!text.trim()) return text;
    const inner = text
        .replaceAll('\\text{', '\\textbf{')
        .replace(/\\mathrm\{([^{}]*)\}/g, '$1');
    const command =
        isItalic || /[α-ωϵϕϑ]/.test(inner) ? '\\boldsymbol' : '\\mathbf';
    const tex = /^\\textbf\{[^{}]*\}$/.test(inner)
        ? inner
        : `${command}{${inner}}`;
    const html = toHtml(tex, 'html');
    if (/\b(mathnormal|mathrm|mathit)\b|class="mop[^"]*">[a-z]/.test(html)) {
        refuse('bold');
    }
    return tex;
};

const styled = (element: Element, text: string): string => {
    const {
        mathvariant = 'normal',
        fontweight = 'normal',
        fontstyle = 'normal',
    } = element.attribs;
    const isItalic = fontstyle === 'italic' || mathvariant === 'italic';
    if (fontweight === 'bold' || /^bold(-italic)?$/.test(mathvariant)) {
        return bold(text, isItalic || mathvariant === 'bold-italic');
    }
    if (mathvariant === 'double-struck') {
        return /^[A-Z]$/.test(text) ? `\\mathbb{${text}}` : refuse('math font');
    }
    if (isItalic || mathvariant === 'normal') return text;
    return refuse(`math font ${mathvariant}`);
};

const over = (element: Element): string => {
    const [base, mark] = children(element);
    const sign = mark && localName(mark) === 'mo' ? textOf(mark).trim() : '';
    const accent = ACCENTS[sign];
    if (base && accent) return `${accent}{${filled(write(base).trim())}}`;
    const [below, above] = parts(element, 2);
    return LARGE.test(below!)
        ? `${below}^{${filled(above)}}`
        : `\\overset{${filled(above)}}{${filled(below)}}`;
};

const table = (element: Element): string => {
    const rows = children(element).map((row) => {
        refuseLayout(row);
        if (localName(row) !== 'mtr') refuse('table row');
        return children(row).map((cell) => {
            refuseLayout(cell);
            return localName(cell) === 'mtd'
                ? styled(cell, all(cell))
                : refuse('cell');
        });
    });
    const width = Math.max(0, ...rows.map((row) => row.length));
    if (!width) refuse('empty table');
    const body = rows.map((row) => row.join(' & ')).join(' \\\\ ');
    return `\\begin{array}{${'l'.repeat(width)}} ${body} \\end{array}`;
};

const write = (element: Element): string => {
    refuseLayout(element);
    switch (localName(element)) {
        case 'math':
        case 'mrow':
        case 'mstyle':
        case 'mpadded': {
            const text = all(element);
            return text.trim() ? styled(element, text) : text;
        }
        // The rest are other notations of the same formula.
        case 'semantics': {
            const first = children(element)[0];
            return first ? write(first) : '';
        }
        case 'mi': {
            const text = textOf(element).trim();
            const name = functionName(text);
            if (name) return styled(element, name);
            if (/^\p{L}{2,}$/u.test(text)) {
                return styled(element, `\\mathrm{${symbols(text)}}`);
            }
            const letter = styled(element, symbols(text));
            return element.attribs.mathvariant === 'normal' && letter
                ? `\\mathrm{${letter}}`
                : letter;
        }
        case 'mn':
            return styled(element, symbols(textOf(element).trim()).replace(/,(?=\d)/g, '{,}'));
        case 'mo': {
            const text = textOf(element).trim();
            if (!text) return textOf(element) ? '\\;' : '';
            return functionName(text) ?? styled(element, symbols(text));
        }
        case 'mtext':
            return styled(element, words(textOf(element)));
        case 'mspace':
            return parseFloat(element.attribs.width ?? '0') > 0 ? '\\;' : '';
        case 'mfrac': {
            const [top, bottom] = parts(element, 2);
            const { linethickness = 'medium' } = element.attribs;
            if (!/^(thin|medium|thick|[\d.]+\w*)$/.test(linethickness)) {
                refuse('fraction line');
            }
            return parseFloat(linethickness) === 0
                ? `\\genfrac{}{}{0pt}{}{${filled(top)}}{${filled(bottom)}}`
                : `\\frac{${filled(top)}}{${filled(bottom)}}`;
        }
        case 'msqrt':
            return `\\sqrt{${filled(all(element).trim())}}`;
        case 'mroot': {
            const [inside, degree] = parts(element, 2);
            const index = /[[\]]/.test(degree!) ? `{${degree}}` : degree;
            return `\\sqrt[${filled(index)}]{${filled(inside)}}`;
        }
        case 'msup': {
            const [base, up] = parts(element, 2);
            if (!up) return `${base} `;
            // The mark is already raised.
            if (/^'+$/.test(up!)) return `{${base}}${up}`;
            return `{${base}}^{${up}}`;
        }
        case 'msub': {
            const [base, down] = parts(element, 2);
            if (!down) return `${base} `;
            return `${LARGE.test(base!) ? base : `{${base}}`}_{${down}}`;
        }
        case 'msubsup':
        case 'munderover': {
            const [base, down, up] = parts(element, 3);
            const isLarge = LARGE.test(base!);
            const limits =
                isLarge && localName(element) === 'munderover' ? '\\limits' : '';
            if (!isLarge && localName(element) === 'munderover') {
                return `\\underset{${filled(down)}}{\\overset{${filled(up)}}{${filled(base)}}}`;
            }
            return `${isLarge ? base : `{${base}}`}${limits}_{${filled(down)}}^{${filled(up)}}`;
        }
        case 'munder': {
            const [base, down] = parts(element, 2);
            return LARGE.test(base!)
                ? `${base}\\limits_{${filled(down)}}`
                : `\\underset{${filled(down)}}{${filled(base)}}`;
        }
        case 'mover':
            return over(element);
        case 'mtable':
            return table(element);
        case 'mfenced': {
            const { open = '(', close = ')', separators = ',' } = element.attribs;
            const separator = symbols(separators.trim().slice(0, 1));
            const inside = children(element).map(write).join(separator);
            return `\\left${symbols(open) || '.'}${inside}\\right${symbols(close) || '.'}`;
        }
        default:
            return refuse(localName(element));
    }
};

// Grows brackets around tall content, and `{` in front of the cases of a
// function, which has no partner.
const TALL = /\\(frac|genfrac|begin|sum|int|sqrt)/;
const growBrackets = (source: string): string => {
    const tex = source.replace(
        /\((\\begin\{array\}.*?\\end\{array\})\)/gs,
        '\\left($1\\right)'
    );
    const bars = /^([^|]*)\|(\\begin\{array\}[^|]*\\end\{array\})\|([^|]*)$/.exec(tex);
    if (bars) return `${bars[1]}\\left|${bars[2]}\\right|${bars[3]}`;
    const cases = /^(.*?)\\\{\s*(\\begin\{array\}.*\\end\{array\})\s*(.*)$/s.exec(tex);
    if (cases && !cases.slice(1).some((part) => /\\[{}]/.test(part))) {
        return `${cases[1]}\\left\\{ ${cases[2]} \\right. ${cases[3]}`.trim();
    }
    if (!TALL.test(tex) || /\\left|\\sqrt\[|\\text\w*\{[^}]*[()[\]]/.test(tex)) return tex;
    // Only a lone outer pair: others might open and close in different parts.
    const outer = /^([^()[\]|]*)([([])([^()[\]]*)([)\]])([^()[\]]*)$/.exec(tex);
    return outer && TALL.test(outer[3]!)
        ? `${outer[1]}\\left${outer[2]}${outer[3]}\\right${outer[4]}${outer[5]}`
        : tex;
};

const ALIKE: Record<string, string> = {
    '−': '-', '–': '-', '∣': '|', '∥': '‖', '∕': '/', '·': '⋅', '〈': '⟨',
    '〉': '⟩', '∙': '⋅', '•': '⋅', '⃗': '→', '~': '∼', '˜': '∼', '⟶': '→', '’': "'", 'ϵ': 'ε',
    'ϕ': 'φ', '∘': '°', '⋯': '…', '∅': '⌀', '∗': '*', 'ı': 'i', 'Ρ': 'P',
};
// Spaces, invisible operators, primes, and the accents of letters in words,
// which KaTeX writes apart from the letter.
const FLAT = /[\s\u2061-\u2064\u200b\ufeff'′″ˊˋ\p{M}]/gu;

/** Every sign a reader sees, in no order, since limits move around. */
const signs = (text: string): string =>
    [...text.normalize('NFKD').replace(FLAT, '')]
        .map((char) => ALIKE[char] ?? char)
        .sort()
        .join('');

const visibleText = (element: Element): string =>
    element.children
        .map((child) => {
            if (isText(child)) return child.data;
            if (!isTag(child)) return '';
            const name = localName(child);
            if (/^annotation/.test(name)) return '';
            if (name === 'mfenced') {
                const { open = '(', close = ')', separators = ',' } = child.attribs;
                const between = separators.trim().slice(0, 1);
                return open + children(child).map((part) => visibleText(part)).join(between) + close;
            }
            if (name === 'mover') {
                const [base, mark] = children(child);
                const accent = mark && ACCENTS[visibleText(mark).trim()];
                // Bars and arrows come in many characters.
                if (base && accent) return `${visibleText(base)}[${accent}]`;
            }
            return visibleText(child);
        })
        .join('');

/** A formula as LaTeX. Throws NotPlainText unless it shows every sign. */
export const latexMath = (math: Element): string => {
    const plain = write(math)
        .replace(/\s+/g, ' ')
        // People see this when they edit the card.
        .replace(/(?<!\\[a-zA-Z]+)\{([\p{L}\d])\}(?=[_^'])/gu, '$1')
        .trim();
    if (!plain) refuse('empty formula');
    if (/\\[()[\]]/.test(plain)) refuse('delimiter in a formula');
    if (/= ?=/.test(plain)) refuse('two relations');
    const tex = growBrackets(plain);
    const html = toHtml(tex, 'mathml');
    const shown = getElementsByTagName('math', parseDocument(html))[0]!;
    if (signs(visibleText(shown)) !== signs(visibleText(math))) {
        refuse('lost a sign');
    }
    const isDisplay =
        math.attribs.display === 'block' || tex.includes('\\begin{array}');
    return isDisplay ? `\\[${tex}\\]` : `\\(${tex}\\)`;
};

/** A sub or superscript in running text that Unicode has no letters for. */
export const latexScript = (text: string, isUp: boolean): string => {
    const tex = `{}${isUp ? '^' : '_'}{${words(text.trim()).trim() || refuse('empty script')}}`;
    toHtml(tex, 'mathml');
    return `\\(${tex}\\)`;
};

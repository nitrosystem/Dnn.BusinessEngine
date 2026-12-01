/**
 * Monaco DSL Formatter & Auto-Indentation (C#-like DSL)
 *
 * Syntax this formatter understands:
 *   - blocks are written with `{` and `}`
 *   - every statement ends with `;`
 *   - `else` / `else if` follow the closing `}` of the previous block
 *
 * Indentation rules:
 *   - the content between `{` and `}` is indented one level deeper
 *   - a line that STARTS with `}` is aligned with the line that opened the block
 *   - braces inside strings and comments are ignored
 *
 * Correct example:
 *   if (User.Age > 18 && User.IsActive)
 *   {
 *       Products = _ServiceResult.Items;
 *       TotalCount = _ServiceResult.TotalCount;
 *   }
 *   else
 *   {
 *       Products = ParseJsonToArray("[]");
 *   }
 *
 * Performance notes (several editors may live on one page):
 *   - No timers, no watchers, no model-wide listeners.
 *   - Everything runs only when Monaco asks for it: Alt+Shift+F, paste,
 *     or when one of the trigger characters ( ; { } Enter ) is typed.
 *   - Typing ordinary characters costs nothing.
 */

import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';

// ─── Constants ───
const INDENT_SIZE = 4;

// Operators that get a space on both sides
const TWO_CHAR_OPS = new Set(['??', '==', '!=', '>=', '<=', '&&', '||']);
const ONE_CHAR_OPS = new Set(['=', '<', '>', '*', '/', '%', '?', ':', '+', '-']);

// ─── Language Configuration (Auto-Indent) ───
export const languageConfiguration = {
    brackets: [
        ['(', ')'],
        ['[', ']'],
        ['{', '}'],
    ],
    autoClosingPairs: [
        { open: '(', close: ')' },
        { open: '[', close: ']' },
        { open: '{', close: '}' },
        { open: '"', close: '"', notIn: ['string', 'comment'] },
        { open: "'", close: "'", notIn: ['string', 'comment'] },
    ],
    surroundingPairs: [
        { open: '(', close: ')' },
        { open: '[', close: ']' },
        { open: '{', close: '}' },
        { open: '"', close: '"' },
        { open: "'", close: "'" },
    ],
    comments: {
        lineComment: '//',
        blockComment: ['/*', '*/'],
    },
    // ─── Indentation rules ───
    indentationRules: {
        // A line that opens a block (ends with `{`) indents the next line
        increaseIndentPattern: /^.*\{[^}"']*$/,
        // A line that starts with `}` is outdented
        decreaseIndentPattern: /^\s*\}/,
        unIndentedLinePattern: /^\s*\/\/.*/,
    },

    // ─── Enter-key rules ───
    onEnterRules: [
        // Between `{` and `}` → the cursor goes to an indented middle line
        {
            beforeText: /\{\s*$/,
            afterText: /^\s*\}/,
            action: {
                indentAction: monaco.languages.IndentAction.IndentOutdent,
            },
        },
        // After `{` → indent
        {
            beforeText: /\{\s*$/,
            action: {
                indentAction: monaco.languages.IndentAction.Indent,
            },
        },
        // `if (...)` and `else` have no extra indent of their own
        // (the `{` on the next line handles it)
    ],
    wordPattern: /(-?\d*\.\d\w*)|([^\`\~\!\@\#\%\^\&\*\(\)\-\=\+\[\{\]\}\\\|\;\:\'\"\,\.\<\>\/\?\s]+)/g,
};

// ══════════════════════════════════════════════
//  Monaco providers
// ══════════════════════════════════════════════

// ─── Document Formatting Provider (Alt+Shift+F) ───
export const documentFormattingProvider = {
    provideDocumentFormattingEdits(model, options) {
        const originalText = model.getValue();
        const formattedText = formatDSLCode(originalText, options);
        if (originalText === formattedText) return [];
        return [{
            range: model.getFullModelRange(),
            text: formattedText,
        }];
    },
};

// ─── Range Formatting Provider (also used by formatOnPaste) ───
export const rangeFormattingProvider = {
    provideDocumentRangeFormattingEdits(model, range, options) {
        // Always work on whole lines so the first line is indented correctly
        const startLine = range.startLineNumber;
        const endLine = range.endLineNumber;
        const fullRange = {
            startLineNumber: startLine,
            startColumn: 1,
            endLineNumber: endLine,
            endColumn: model.getLineMaxColumn(endLine),
        };

        const original = model.getValueInRange(fullRange);
        // The nesting level at the start of the range comes from the lines above it
        const state = getStateBefore(model, startLine);
        const formatted = formatLines(
            original.split('\n'),
            state.level,
            state.inBlockComment,
            getIndentString(options),
            false
        ).join('\n');

        if (original === formatted) return [];
        return [{ range: fullRange, text: formatted }];
    },
};

// ─── On-Type Formatting Provider ───
// Fires only when one of these characters is typed:
//   ;  → format the line that was just finished
//   Enter → format the line we just left
//   {  } → fix the indentation of the current line
export const onTypeFormattingProvider = {
    autoFormatTriggerCharacters: [';', '}', '{', '\n'],
    provideOnTypeFormattingEdits(model, position, ch, options) {
        const lineNumber = position.lineNumber;

        if (ch === '\n') {
            // The cursor is on the NEW line; format the one above it.
            return lineNumber > 1 ? formatLineEdit(model, lineNumber - 1, options) : [];
        }

        if (ch === ';') {
            // Only when the cursor is at the end of the line, so that the
            // caret is never moved by the edit.
            const content = model.getLineContent(lineNumber);
            if (position.column !== content.length + 1) return [];
            return formatLineEdit(model, lineNumber, options);
        }

        if (ch === '{' || ch === '}') {
            // Only the leading whitespace is touched (always before the caret)
            return indentOnlyEdit(model, lineNumber, options);
        }

        return [];
    },
};

// ══════════════════════════════════════════════
//  Core formatting engine
// ══════════════════════════════════════════════

function getIndentString(options) {
    const tabSize = options?.tabSize ?? INDENT_SIZE;
    const insertSpaces = options?.insertSpaces ?? true;
    return insertSpaces ? ' '.repeat(tabSize) : '\t';
}

/**
 * Fully format DSL code.
 *
 * @param {string} code - Raw source code
 * @param {object} options - Monaco formatting options (tabSize, insertSpaces)
 * @returns {string} Formatted code
 */
export function formatDSLCode(code, options) {
    if (!code || code.trim() === '') return code;
    return formatLines(code.split('\n'), 0, false, getIndentString(options), true).join('\n');
}

/**
 * Format an array of lines.
 *
 * @param {string[]} lines
 * @param {number} level - Nesting level at the first line
 * @param {boolean} inBlockComment - Is the first line inside a block comment?
 * @param {string} indentStr - One indentation unit
 * @param {boolean} trimTrailing - Remove blank lines at the end
 * @returns {string[]}
 */
function formatLines(lines, level, inBlockComment, indentStr, trimTrailing) {
    const result = [];

    for (const raw of lines) {
        // A line that starts inside /* ... */ is kept exactly as the user wrote it
        if (inBlockComment) {
            const info = analyzeLine(raw, true);
            result.push(raw.replace(/\s+$/, ''));
            inBlockComment = info.inBlockComment;
            level = Math.max(0, level + info.opens - info.closes);
            continue;
        }

        const trimmed = raw.trim();

        // Empty line → collapse consecutive blank lines to one
        if (trimmed === '') {
            if (result.length > 0 && result[result.length - 1].trim() === '') continue;
            result.push('');
            continue;
        }

        const info = analyzeLine(trimmed, false);

        // A line that starts with `}` goes back to the level of its `{`
        const lineLevel = Math.max(0, level - info.leadingClosers);
        result.push(indentStr.repeat(lineLevel) + formatLineContent(trimmed));

        level = Math.max(0, level + info.opens - info.closes);
        inBlockComment = info.inBlockComment;
    }

    if (trimTrailing) {
        while (result.length > 0 && result[result.length - 1].trim() === '') {
            result.pop();
        }
    }
    return result;
}

/**
 * Scan one line and report its braces.
 * Braces inside strings and comments are ignored.
 *
 * @param {string} line
 * @param {boolean} inBlockComment - Does the line start inside a block comment?
 * @returns {{opens:number, closes:number, leadingClosers:number,
 *            braces:string, inBlockComment:boolean}}
 */
export function analyzeLine(line, inBlockComment) {
    let opens = 0;
    let closes = 0;
    let leadingClosers = 0;
    let braces = '';
    let seenCode = false;
    let quote = null;

    for (let i = 0; i < line.length; i++) {
        const c = line[i];

        if (inBlockComment) {
            if (c === '*' && line[i + 1] === '/') {
                inBlockComment = false;
                i++;
            }
            continue;
        }
        if (quote) {
            if (c === '\\') i++;
            else if (c === quote) quote = null;
            continue;
        }
        if (c === '"' || c === "'") {
            quote = c;
            seenCode = true;
            continue;
        }
        if (c === '/' && line[i + 1] === '/') break;
        if (c === '/' && line[i + 1] === '*') {
            inBlockComment = true;
            i++;
            continue;
        }
        if (c === '{') {
            opens++;
            braces += '{';
            seenCode = true;
        } else if (c === '}') {
            closes++;
            braces += '}';
            if (!seenCode) leadingClosers++;
        } else if (c !== ' ' && c !== '\t') {
            seenCode = true;
        }
    }

    return { opens, closes, leadingClosers, braces, inBlockComment };
}

/**
 * Nesting level (and block-comment state) at the START of a line,
 * computed from all the lines above it.
 * Runs only on demand (paste / trigger characters), never per keystroke.
 */
function getStateBefore(model, lineNumber) {
    let level = 0;
    let inBlockComment = false;
    for (let i = 1; i < lineNumber; i++) {
        const info = analyzeLine(model.getLineContent(i), inBlockComment);
        level = Math.max(0, level + info.opens - info.closes);
        inBlockComment = info.inBlockComment;
    }
    return { level, inBlockComment };
}

/**
 * Edit that formats a single line (indent + spacing).
 */
function formatLineEdit(model, lineNumber, options) {
    const raw = model.getLineContent(lineNumber);
    if (raw.trim() === '') return [];

    const state = getStateBefore(model, lineNumber);
    if (state.inBlockComment) return [];

    const formatted = formatLines([raw], state.level, false, getIndentString(options), false)[0];
    if (formatted === raw) return [];

    return [{
        range: {
            startLineNumber: lineNumber,
            startColumn: 1,
            endLineNumber: lineNumber,
            endColumn: raw.length + 1,
        },
        text: formatted,
    }];
}

/**
 * Edit that fixes only the leading whitespace of a line.
 */
function indentOnlyEdit(model, lineNumber, options) {
    const raw = model.getLineContent(lineNumber);
    const state = getStateBefore(model, lineNumber);
    if (state.inBlockComment) return [];

    const info = analyzeLine(raw.trim(), false);
    const wanted = getIndentString(options).repeat(Math.max(0, state.level - info.leadingClosers));
    const current = raw.match(/^[ \t]*/)[0];
    if (current === wanted) return [];

    return [{
        range: {
            startLineNumber: lineNumber,
            startColumn: 1,
            endLineNumber: lineNumber,
            endColumn: current.length + 1,
        },
        text: wanted,
    }];
}

// ─── Content-formatting helpers ───

/**
 * Format the content of a single line (no indent changes).
 * Comments are kept untouched.
 */
function formatLineContent(line) {
    const commentStart = findCommentStart(line);
    if (commentStart === -1) return formatCode(line);

    const code = line.slice(0, commentStart).trim();
    const comment = line.slice(commentStart);
    return code ? formatCode(code) + ' ' + comment : comment;
}

/**
 * Index where a `//` or `/*` comment begins (outside strings), or -1.
 */
function findCommentStart(line) {
    let quote = null;
    for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (quote) {
            if (c === '\\') i++;
            else if (c === quote) quote = null;
            continue;
        }
        if (c === '"' || c === "'") {
            quote = c;
            continue;
        }
        if (c === '/' && (line[i + 1] === '/' || line[i + 1] === '*')) return i;
    }
    return -1;
}

/**
 * Is a `+` / `-` at this point a binary operator (and not a sign)?
 * It is binary when the previous token is a value: name, number,
 * `)`, `]` or the closing quote of a string.
 */
function isBinaryContext(out) {
    const prev = out.replace(/ +$/, '').slice(-1);
    return prev !== '' && /[\w)\]"']/.test(prev);
}

/**
 * Normalize whitespace, add spaces around operators and after commas.
 * String literals are never modified.
 */
function formatCode(code) {
    let out = '';
    let quote = null;
    let i = 0;

    while (i < code.length) {
        const ch = code[i];

        // ─── Inside a string: copy as-is ───
        if (quote) {
            out += ch;
            if (ch === '\\' && i + 1 < code.length) {
                out += code[i + 1];
                i += 2;
                continue;
            }
            if (ch === quote) quote = null;
            i++;
            continue;
        }
        if (ch === '"' || ch === "'") {
            quote = ch;
            out += ch;
            i++;
            continue;
        }

        // ─── Whitespace → a single space ───
        if (ch === ' ' || ch === '\t') {
            if (out !== '' && !out.endsWith(' ')) out += ' ';
            i++;
            continue;
        }

        // ─── Comma: no space before, one after ───
        if (ch === ',') {
            out = out.replace(/ +$/, '') + ', ';
            i++;
            while (code[i] === ' ' || code[i] === '\t') i++;
            continue;
        }

        // ─── Semicolon: no space before, one after (if more code follows) ───
        if (ch === ';') {
            out = out.replace(/ +$/, '') + ';';
            i++;
            if (i < code.length && code[i] !== ' ' && code[i] !== '\t') out += ' ';
            continue;
        }

        // ─── Braces: `){` → `) {`   and   `}else` → `} else` ───
        if (ch === '{') {
            if (out !== '' && !out.endsWith(' ')) out += ' ';
            out += ch;
            i++;
            if (i < code.length && code[i] !== ' ' && code[i] !== '\t' && code[i] !== '}') out += ' ';
            continue;
        }
        if (ch === '}') {
            out += ch;
            i++;
            if (i < code.length && /[A-Za-z_]/.test(code[i])) out += ' ';
            continue;
        }

        // ─── Operators: one space on each side ───
        const two = code.slice(i, i + 2);
        const op = TWO_CHAR_OPS.has(two) ? two : (ONE_CHAR_OPS.has(ch) ? ch : null);
        if (op) {
            // `-x` / `+x` / `= -1` → a sign, not an operator
            if ((op === '+' || op === '-') && !isBinaryContext(out)) {
                out += op;
                i++;
                continue;
            }
            const left = out.replace(/ +$/, '');
            out = (left === '' ? '' : left + ' ') + op + ' ';
            i += op.length;
            while (code[i] === ' ' || code[i] === '\t') i++;
            continue;
        }

        out += ch;
        i++;
    }

    out = out.replace(/ +$/, '');

    // `if(` / `else if(` → `if (` / `else if (`
    out = out.replace(/^(else if|if)\s*\(/, '$1 (');
    return out;
}

// ─── Provider registration ───
/**
 * Register the formatter and language configuration.
 *
 * @param {string} languageId - Identifier of the DSL language
 */
export function registerDSLFormatter(languageId) {
    // 1. Language Configuration (auto-indent + brackets)
    monaco.languages.setLanguageConfiguration(
        languageId,
        languageConfiguration
    );

    // 2. Document Formatting (Alt+Shift+F)
    monaco.languages.registerDocumentFormattingEditProvider(
        languageId,
        documentFormattingProvider
    );

    // 3. Range Formatting (format a portion of the code, formatOnPaste)
    monaco.languages.registerDocumentRangeFormattingEditProvider(
        languageId,
        rangeFormattingProvider
    );

    // 4. On-Type Formatting (format while typing)
    monaco.languages.registerOnTypeFormattingEditProvider(
        languageId,
        onTypeFormattingProvider
    );
}

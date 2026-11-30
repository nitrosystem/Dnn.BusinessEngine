// Binary operators from the lowest to the highest precedence (same order as JavaScript).
// Inside one level the longer operators come first, so "===" is not read as "==".
const BINARY_LEVELS = [
    ["===", "!==", "==", "!="],   // equality
    [">=", "<=", ">", "<"],       // relational
    ["+", "-"],                   // additive
    ["*", "/", "%"]               // multiplicative
];

export class ExpressionService {
    constructor(options = {}) {
        this.filters = {};

        // Functions callable inside expressions, e.g. max(a, b) or !isEmpty(name).
        // Register with:  service.functions.max = (...args) => Math.max(...args);
        this.functions = {};

        this.allowLegacyKeywords = options.allowLegacyKeywords !== false;
        this.throwOnError = options.throwOnError === true;
        this.cacheSize = Number.isInteger(options.cacheSize) && options.cacheSize >= 0
            ? options.cacheSize
            : 500;

        this._cache = new Map();
        this._warned = new Set();
    }

    evaluateCondition(expr, data) {
        if (!expr)
            return false;
        else if (typeof expr !== "string")
            return true;

        try {
            const ast = this._cached("c:" + expr.trim(), () => this._parseExpression(expr.trim()));
            return this._evaluateExpressionTree(ast, data)
                ? true
                : false;
        } catch (error) {
            return this._onError(expr, error, false);
        }
    }

    evaluateExpression(expr, data) {
        if (!expr || typeof expr !== "string") return expr;

        try {
            const pipeline = this._cached("e:" + expr.trim(), () => this._compilePipeline(expr.trim()));
            let value = this._evaluateExpressionTree(pipeline.ast, data);

            for (const step of pipeline.filters) {
                const filter = this._getRegistered(this.filters, step.name);
                if (!filter) {
                    this._warnOnce(`filter:${step.name}`, `filter "${step.name}" is not registered.`);
                    continue;
                }

                // a copy, so a filter that modifies its args cannot corrupt the cached pipeline
                value = filter(value, step.args.slice());
            }

            return value;
        } catch (error) {
            return this._onError(expr, error, undefined);
        }
    }

    extractPropertyPaths(expression) {
        if (!expression) return [];

        // Only the part before the first filter ("name | upper" -> "name"), so filter names are not
        // reported as properties. Then a?.b -> a.b (but "x ?.5 : 1" is a ternary and stays untouched).
        const sanitized = this._stripStringLiterals(this._splitFilters(expression)[0])
            .replace(/\?\.(?!\d)/g, ".");

        // Remove functionName(
        const withoutFunctions = sanitized.replace(
            /\b[a-zA-Z_$][\w$]*\s*\(/g,
            "("
        );

        const regex = /\b[a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*)*\b/g;
        const matches = withoutFunctions.match(regex) || [];

        const blacklist = new Set([
            'true', 'false', 'null', 'undefined',
            'NaN', 'Infinity', 'and', 'or'
        ]);

        return [...new Set(
            matches.filter(x => !blacklist.has(x))
        )];
    }

    _stripStringLiterals(expr) {
        return expr.replace(
            /(['"`])(?:\\.|(?!\1)[^\\])*\1/g,
            ''
        );
    }

    /** True for 'text' and "text" (not for `text`, and not for a lone quote character). */
    _isQuoted(s) {
        return s.length >= 2 &&
            ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"')));
    }

    /** 'it\'s' -> it's.  Supports \' \" \` \\ \n \t \r; any other backslash is kept as it is. */
    _unquote(quoted) {
        return quoted.slice(1, -1).replace(
            /\\(['"`\\ntr])/g,
            (_, c) => ({ n: "\n", t: "\t", r: "\r" })[c] ?? c
        );
    }

    // ------------------------------------------------------------------
    // Cache / diagnostics helpers
    // ------------------------------------------------------------------

    /** Small bounded cache (oldest entry is dropped first). Nothing is cached if the factory throws. */
    _cached(key, factory) {
        if (this.cacheSize === 0) return factory();

        let value = this._cache.get(key);
        if (value === undefined) {
            value = factory();
            if (this._cache.size >= this.cacheSize)
                this._cache.delete(this._cache.keys().next().value);
            this._cache.set(key, value);
        }
        return value;
    }

    _warnOnce(key, message) {
        if (this._warned.has(key)) return;
        if (this._warned.size >= 200) this._warned.clear();
        this._warned.add(key);
        console.warn(`ExpressionService: ${message}`);
    }

    _onError(expr, error, fallback) {
        if (this.throwOnError) throw error;
        this._warnOnce(`error:${expr}:${error?.message}`, `error while evaluating "${expr}": ${error?.message ?? error}`);
        return fallback;
    }

    /**
     * Returns registry[name] only if it is a function that the registry itself provides.
     * Names inherited from Object.prototype (constructor, toString, ...) are never callable.
     */
    _getRegistered(registry, name) {
        const fn = registry?.[name];
        if (typeof fn !== "function" || fn === Object.prototype[name]) return null;
        return fn;
    }

    // ------------------------------------------------------------------
    // Filters:  expr | filter:arg:'arg' | filter2
    // ------------------------------------------------------------------

    _compilePipeline(expr) {
        const parts = this._splitFilters(expr);
        return {
            ast: this._parseExpression(parts[0]),
            filters: parts.slice(1).map(p => this._parseFilterCall(p))
        };
    }

    /**
     * Splits "expr | filter:arg | filter2" on the single "|" characters
     * that are outside of strings / parentheses / brackets.
     * "||" is never treated as a separator.
     */
    _splitFilters(expr) {
        const parts = [];
        let depth = 0, quote = null, current = "";

        for (let i = 0; i < expr.length; i++) {
            const c = expr[i];

            if (quote) {
                current += c;
                if (c === "\\" && i + 1 < expr.length) current += expr[++i];
                else if (c === quote) quote = null;
                continue;
            }

            if (c === "'" || c === '"' || c === "`") {
                quote = c;
                current += c;
                continue;
            }

            if (c === "(" || c === "[") depth++;
            else if (c === ")" || c === "]") depth--;

            if (c === "|" && expr[i + 1] === "|") {
                current += "||";
                i++;
                continue;
            }

            if (c === "|" && depth === 0) {
                parts.push(current.trim());
                current = "";
                continue;
            }

            current += c;
        }

        parts.push(current.trim());
        return parts;
    }

    /** "date:'HH:mm':true" -> { name: "date", args: ["HH:mm", true] } (a ":" inside quotes is kept). */
    _parseFilterCall(part) {
        const [name, ...rawArgs] = this._splitOutsideQuotes(part, ":").map(s => s.trim());
        return {
            name,
            args: rawArgs.map(a => this._parseFilterArg(a, name))
        };
    }

    _parseFilterArg(a, filterName) {
        if (a === "") return "";
        if (a === "true") return true;
        if (a === "false") return false;
        if (!isNaN(a)) return Number(a);
        if (this._isQuoted(a)) return this._unquote(a);

        this._warnOnce(
            `filterArg:${filterName}:${a}`,
            `argument ${a} of filter "${filterName}" is not a number, boolean or quoted string; an empty string is used.`
        );
        return '';
    }

    _splitOutsideQuotes(str, separator) {
        const parts = [];
        let quote = null, current = "";

        for (let i = 0; i < str.length; i++) {
            const c = str[i];

            if (quote) {
                current += c;
                if (c === "\\" && i + 1 < str.length) current += str[++i];
                else if (c === quote) quote = null;
                continue;
            }

            if (c === "'" || c === '"' || c === "`") {
                quote = c;
                current += c;
                continue;
            }

            if (c === separator) {
                parts.push(current);
                current = "";
                continue;
            }

            current += c;
        }

        parts.push(current);
        return parts;
    }

    // ------------------------------------------------------------------
    // Parser. Precedence (lowest -> highest), same as JavaScript:
    //   ternary  <  ??  <  ||  <  &&  <  equality  <  relational  <  additive  <  multiplicative
    //            <  unary (! - +)  <  value / (group) / fn()
    // ------------------------------------------------------------------

    _parseExpression(expression) {
        expression = expression?.trim();
        if (!expression) return { type: "Literal", value: false };

        if (this._isWrappedByParens(expression))
            return this._parseExpression(expression.slice(1, -1));

        // ternary
        const ternary = this._findTopLevelTernary(expression);
        if (ternary) {
            return {
                type: "Ternary",
                condition: this._parseExpression(ternary.condition),
                thenExpr: this._parseExpression(ternary.thenExpr),
                elseExpr: this._parseExpression(ternary.elseExpr)
            };
        }

        // Detect ?? (nullish coalescing: the right side is used only for null / undefined)
        const nullishOp = this._findTopLevelOperator(expression, ["??"]);
        if (nullishOp) {
            return {
                type: "Nullish",
                left: this._parseExpression(expression.substring(0, nullishOp.index)),
                right: this._parseExpression(expression.substring(nullishOp.index + nullishOp.length))
            };
        }

        // Detect || (and legacy "or")
        const orOp = this._findTopLevelOperator(expression, this._logicalOperators("or"));
        if (orOp) {
            return {
                type: "Or",
                left: this._parseExpression(expression.substring(0, orOp.index)),
                right: this._parseExpression(expression.substring(orOp.index + orOp.length))
            };
        }

        // Detect && (and legacy "and")
        const andOp = this._findTopLevelOperator(expression, this._logicalOperators("and"));
        if (andOp) {
            return {
                type: "And",
                left: this._parseExpression(expression.substring(0, andOp.index)),
                right: this._parseExpression(expression.substring(andOp.index + andOp.length))
            };
        }

        return this._parseBinary(expression);
    }

    /**
     * Binary operators (comparison and arithmetic), table-driven by BINARY_LEVELS.
     * Level 0 is tried first and is the weakest, so "a == b + 1" is "a == (b + 1)".
     * Inside one level operators are left-associative: "a - b - c" is "(a - b) - c"
     * (the split happens on the LAST top-level operator of that level).
     * When a level has no operator, the next (stronger) level is tried; after the
     * last level the text is a unary / value.
     */
    _parseBinary(expression, level = 0) {
        expression = expression?.trim();
        if (!expression) return { type: "Literal", value: false };

        if (level >= BINARY_LEVELS.length)
            return this._parseUnary(expression);

        const found = this._findTopLevelBinary(expression, BINARY_LEVELS[level]);
        if (!found)
            return this._parseBinary(expression, level + 1);

        return {
            type: "Binary",
            op: found.op,
            left: this._parseBinary(expression.substring(0, found.index), level),
            right: this._parseBinary(expression.substring(found.index + found.op.length), level + 1)
        };
    }

    /**
     * Handles the prefix operators "!", "-", "+" and the highest-precedence items:
     * (group), value, fn(...).
     * Prefix operators bind tighter than any binary operator, so "!a == b" is "(!a) == b"
     * and "-a + b" is "(-a) + b", exactly like JavaScript.
     */
    _parseUnary(expression) {
        expression = expression?.trim();
        if (!expression) return { type: "Literal", value: false };

        if (expression.startsWith("!"))
            return { type: "Not", expr: this._parseUnary(expression.slice(1)) };

        if (expression.startsWith("-"))
            return { type: "Negate", expr: this._parseUnary(expression.slice(1)) };

        if (expression.startsWith("+"))
            return { type: "ToNumber", expr: this._parseUnary(expression.slice(1)) };

        if (this._isWrappedByParens(expression))
            return this._parseExpression(expression.slice(1, -1));

        return this._parseValue(expression);
    }

    /**
     * Finds the LAST top-level occurrence of one of the given binary operators
     * (outside of (), [] and string literals). Returns { index, op } or null.
     * The operators must be listed longest first so "===" is not read as "==".
     */
    _findTopLevelBinary(expr, operators) {
        let depth = 0, quote = null, found = null;

        for (let i = 0; i < expr.length; i++) {
            const c = expr[i];

            if (quote) {
                if (c === "\\") i++;
                else if (c === quote) quote = null;
                continue;
            }

            if (c === "'" || c === '"' || c === "`") {
                quote = c;
                continue;
            }

            if (c === "(" || c === "[") depth++;
            else if (c === ")" || c === "]") depth--;

            // i === 0: an operator needs something on its left
            if (depth !== 0 || i === 0) continue;

            for (const op of operators) {
                // an operator also needs something on its right
                if (!this._startsWith(expr, op, i) || i + op.length >= expr.length) continue;

                // "+" and "-" can also be a sign ("a == -1", "a * -b", "1e-3")
                if ((op === "+" || op === "-") && !this._isBinarySign(expr, i)) continue;

                found = { index: i, op };
                i += op.length - 1; // do not re-read the characters of this operator
                break;
            }
        }

        return found;
    }

    /**
     * Is the "+" / "-" at index i a binary operator (a - b) and not a sign (-b, a * -b, 1e-3)?
     * It is binary only when what comes before it ends an operand: a name, number, ")", "]" or a string.
     */
    _isBinarySign(expr, i) {
        const left = expr.substring(0, i).trimEnd();

        if (!left || !/[\w$)\]'"`]$/.test(left)) return false;                      // after an operator or "("
        if (/(?:^|[^\w$.])(?:\d+\.?\d*|\.\d+)[eE]$/.test(left)) return false;        // exponent: 1e-3, 2E+5

        return true;
    }

    _logicalOperators(kind) {
        const symbol = kind === "or" ? "||" : "&&";
        return this.allowLegacyKeywords ? [symbol, kind] : [symbol];
    }

    _isWordChar(ch) {
        return /[a-zA-Z0-9_$]/.test(ch);
    }

    /**
     * Finds the first top-level (outside of (), [] and string literals)
     * occurrence of any of the given operators.
     * Word operators (and / or) need word boundaries, symbol operators don't.
     * Returns { index, length } or null.
     */
    _findTopLevelOperator(expr, operators) {
        let depth = 0, quote = null;

        for (let i = 0; i < expr.length; i++) {
            const c = expr[i];

            if (quote) {
                if (c === "\\") i++;
                else if (c === quote) quote = null;
                continue;
            }

            if (c === "'" || c === '"' || c === "`") {
                quote = c;
                continue;
            }

            if (c === "(" || c === "[") depth++;
            else if (c === ")" || c === "]") depth--;

            if (depth !== 0) continue;

            for (const op of operators) {
                if (!this._startsWith(expr, op, i)) continue;

                if (/^[a-zA-Z]+$/.test(op)) {
                    const charBefore = i > 0 ? expr[i - 1] : null;
                    const charAfter = i + op.length < expr.length ? expr[i + op.length] : null;
                    const beforeOk = charBefore === null || !this._isWordChar(charBefore);
                    const afterOk = charAfter === null || !this._isWordChar(charAfter);
                    if (!beforeOk || !afterOk) continue;
                }

                return { index: i, length: op.length };
            }
        }

        return null;
    }

    /**
     * True only if the first "(" and the last ")" belong to each other.
     * "(a) && (b)" starts with "(" and ends with ")" but is NOT wrapped.
     */
    _isWrappedByParens(expr) {
        if (!expr.startsWith("(") || !expr.endsWith(")")) return false;

        let depth = 0, quote = null;
        for (let i = 0; i < expr.length; i++) {
            const c = expr[i];

            if (quote) {
                if (c === "\\") i++;
                else if (c === quote) quote = null;
                continue;
            }

            if (c === "'" || c === '"' || c === "`") {
                quote = c;
                continue;
            }

            if (c === "(") depth++;
            else if (c === ")") {
                depth--;
                if (depth < 0) return false;
                if (depth === 0 && i < expr.length - 1) return false;
            }
        }

        return depth === 0;
    }

    _parseValue(raw) {
        if (!raw) return { type: "Literal", value: false };
        if (raw === "true") return { type: "Literal", value: true };
        if (raw === "false") return { type: "Literal", value: false };
        if (raw === "null") return { type: "Literal", value: null };
        if (raw === "undefined") return { type: "Literal", value: undefined };
        if (raw === "NaN") return { type: "Literal", value: NaN };
        if (!isNaN(raw)) return { type: "Literal", value: Number(raw) };
        if (this._isQuoted(raw)) return { type: "Literal", value: this._unquote(raw) };

        // function call
        const fnMatch = raw.match(/^([a-zA-Z_$][\w$]*)\((.*)\)$/);
        if (fnMatch) {
            const [, name, argsRaw] = fnMatch;
            return {
                type: "FunctionCall",
                name,
                args: this._splitArguments(argsRaw).map(a => this._parseExpression(a))
            };
        }

        return { type: "Variable", name: raw };
    }

    // ------------------------------------------------------------------
    // Evaluation
    // ------------------------------------------------------------------

    _evaluateExpressionTree(node, data) {
        switch (node.type) {
            case "Literal": return node.value;
            case "Variable": return this._resolveVariable(node.name, data);
            case "FunctionCall": return this._callFunction(node, data);
            case "Not": return !this._evaluateExpressionTree(node.expr, data);
            case "Negate": return -this._evaluateExpressionTree(node.expr, data);
            case "ToNumber": return +this._evaluateExpressionTree(node.expr, data);
            case "Nullish": return this._evaluateExpressionTree(node.left, data) ?? this._evaluateExpressionTree(node.right, data);
            case "And": return this._evaluateExpressionTree(node.left, data) && this._evaluateExpressionTree(node.right, data);
            case "Or": return this._evaluateExpressionTree(node.left, data) || this._evaluateExpressionTree(node.right, data);
            case "Binary": {
                const left = this._evaluateExpressionTree(node.left, data);
                const right = this._evaluateExpressionTree(node.right, data);
                switch (node.op) {
                    case "===": return left === right;
                    case "!==": return left !== right;
                    case "==": return left == right;
                    case "!=": return left != right;
                    case ">": return left > right;
                    case "<": return left < right;
                    case ">=": return left >= right;
                    case "<=": return left <= right;
                    case "+": return left + right;
                    case "-": return left - right;
                    case "*": return left * right;
                    case "/": return left / right;
                    case "%": return left % right;
                    default: return false;
                }
            }
            case "Ternary": {
                const cond = this._evaluateExpressionTree(node.condition, data);
                return cond
                    ? this._evaluateExpressionTree(node.thenExpr, data)
                    : this._evaluateExpressionTree(node.elseExpr, data);
            }
        }

        return false;
    }

    _callFunction(node, data) {
        const fn = this._getRegistered(this.functions, node.name);

        if (!fn) {
            this._warnOnce(`function:${node.name}`, `function "${node.name}" is not registered.`);
            return false; // same result as before function calls were evaluated
        }

        const args = node.args.map(a => this._evaluateExpressionTree(a, data));
        return fn(...args);
    }

    /**
     * Resolves a path such as: a.b["x"].y[row.id]   or   a?.b?.[0]
     * Missing / null parents give undefined (never throw).
     */
    _resolveVariable(path, data) {
        if (!path) return undefined;

        const tokens = this._tokenizePath(path);
        if (tokens.length === 0) return undefined;

        let obj = data;

        for (const part of tokens) {
            if (obj === null || obj === undefined) return undefined;

            let key = part.value;
            if (part.computed) {
                key = key.trim();
                if (this._isQuoted(key)) {
                    key = this._unquote(key);
                } else {
                    key = this.evaluateExpression(key, data);
                }
            }

            if (this._isForbiddenKey(key)) return undefined;
            obj = obj[key];
        }

        return obj;
    }

    /** Never walk into the prototype chain's escape hatches. */
    _isForbiddenKey(key) {
        return key === "__proto__" || key === "constructor" || key === "prototype";
    }

    /**
     * "a.b[row.id]['x.y'][list[0]]"  ->  a, b, [row.id], ['x.y'], [list[0]]
     * Handles nested brackets and quotes; "?." is treated like ".".
     */
    _tokenizePath(path) {
        const tokens = [];
        let current = "";

        const flush = () => {
            const value = current.trim();
            if (value) tokens.push({ computed: false, value });
            current = "";
        };

        let i = 0;
        while (i < path.length) {
            const c = path[i];

            if (c === ".") {
                flush();
                i++;
                continue;
            }

            if (c === "?" && path[i + 1] === ".") {
                flush();
                i += 2;
                continue;
            }

            if (c === "[") {
                flush();

                let depth = 1, quote = null, j = i + 1;
                for (; j < path.length; j++) {
                    const d = path[j];
                    if (quote) {
                        if (d === "\\") j++;
                        else if (d === quote) quote = null;
                        continue;
                    }
                    if (d === "'" || d === '"') { quote = d; continue; }
                    if (d === "[") depth++;
                    else if (d === "]" && --depth === 0) break;
                }

                tokens.push({ computed: true, value: path.substring(i + 1, j) });
                i = j + 1;
                continue;
            }

            current += c;
            i++;
        }

        flush();
        return tokens;
    }

    /**
     * Finds the top-level "cond ? then : else".
     * - "?" and ":" inside strings, (), [] are ignored
     * - "?." (optional chaining) and "??" are not ternary operators
     * - nested ternaries work in both branches: "a ? b ? 1 : 2 : 3"  and  "a ? 1 : b ? 2 : 3"
     */
    _findTopLevelTernary(expr) {
        let depth = 0, quote = null, questionIndex = -1, nested = 0;

        for (let i = 0; i < expr.length; i++) {
            const c = expr[i];

            if (quote) {
                if (c === "\\") i++;
                else if (c === quote) quote = null;
                continue;
            }

            if (c === "'" || c === '"' || c === "`") {
                quote = c;
                continue;
            }

            if (c === "(" || c === "[") { depth++; continue; }
            if (c === ")" || c === "]") { depth--; continue; }
            if (depth !== 0) continue;

            if (c === "?") {
                const next = expr[i + 1];
                const afterNext = expr[i + 2];

                if (next === "?") { i++; continue; }                          // ??
                if (next === "." && !(afterNext >= "0" && afterNext <= "9")) {  // ?.
                    i++;
                    continue;
                }

                if (questionIndex === -1) questionIndex = i;
                else nested++;
            }
            else if (c === ":" && questionIndex !== -1) {
                if (nested > 0) {
                    nested--;
                    continue;
                }

                return {
                    condition: expr.substring(0, questionIndex).trim(),
                    thenExpr: expr.substring(questionIndex + 1, i).trim(),
                    elseExpr: expr.substring(i + 1).trim()
                };
            }
        }

        return null;
    }

    _splitArguments(expr) {
        const args = [];
        let depth = 0, quote = null, current = "";

        for (let i = 0; i < expr.length; i++) {
            const c = expr[i];

            // a comma inside a string ('a,b') or a nested call/index is not an argument separator
            if (quote) {
                current += c;
                if (c === "\\" && i + 1 < expr.length) current += expr[++i];
                else if (c === quote) quote = null;
                continue;
            }

            if (c === "'" || c === '"' || c === "`") {
                quote = c;
                current += c;
                continue;
            }

            if (c === "," && depth === 0) {
                args.push(current.trim());
                current = "";
                continue;
            }
            if (c === "(" || c === "[") depth++;
            if (c === ")" || c === "]") depth--;
            current += c;
        }
        if (current.trim()) args.push(current.trim());
        return args;
    }

    _startsWith = (str, search, position = 0) => str.slice(position, position + search.length) === search;
}

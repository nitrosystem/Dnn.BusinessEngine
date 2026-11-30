using Newtonsoft.Json.Linq;
using NitroSystem.Dnn.BusinessEngine.Core.DslEngine.Enums;
using NitroSystem.Dnn.BusinessEngine.Core.DslEngine.Models;
using System;
using System.Collections.Generic;
using System.Text;

namespace NitroSystem.Dnn.BusinessEngine.Core.DslEngine
{
    public sealed class Tokenizer
    {
        private readonly string _text;
        private int _pos;
        private TokenType? _lastTokenType;

        public Tokenizer(string text)
        {
            _text = text;
        }

        /// <summary>
        /// Eager tokenization — unchanged public contract, still returns a List&lt;Token&gt;.
        /// Existing callers (full DSL script parsing) are unaffected.
        /// </summary>
        public List<Token> Tokenize() => new List<Token>(TokenizeCore());

        /// <summary>
        /// NEW: lazy, pull-based tokenization. Consumers (like DslParser fed from
        /// TemplateParser's inline-expression boundary detection) only pull as many
        /// tokens as they actually need — the Tokenizer never has to process, and
        /// potentially throw on, text beyond that point (e.g. surrounding HTML that
        /// isn't valid DSL syntax at all).
        /// </summary>
        public IEnumerable<Token> TokenizeLazy() => TokenizeCore();

        private IEnumerable<Token> TokenizeCore()
        {
            bool stopped = false;

            while (!stopped && !IsEnd())
            {
                char c = Peek();

                if (char.IsWhiteSpace(c))
                {
                    _pos++;
                    continue;
                }

                if (char.IsLetter(c) || c == '_')
                {
                    yield return ReadIdentifier();
                    continue;
                }

                if (char.IsDigit(c))
                {
                    yield return ReadNumber();
                    continue;
                }

                switch (c)
                {
                    // CHANGED: arithmetic operators are always emitted as operator tokens.
                    // The parser decides whether "-" / "+" is binary (a - b) or unary (-b).
                    // Before, an operator without a left operand was not consumed at all, so
                    // _pos never advanced -> infinite loop on input like "-x", "+ 1" or "* 5".
                    case '+': yield return Simple(TokenType.Add); break;
                    case '-': yield return Simple(TokenType.Subtract); break;
                    case '*': yield return Simple(TokenType.Multiply); break;
                    case '/': yield return Simple(TokenType.Divide); break;
                    case '%': yield return Simple(TokenType.Modulo); break;

                    case '=':
                        if (Peek(1) == '=')
                        {
                            Advance(); // =
                            Advance(); // =
                            yield return new Token(TokenType.DoubleEquals, "==", _pos - 2);
                        }
                        else
                        {
                            Advance();
                            yield return new Token(TokenType.Equals, "=", _pos - 1);
                        }
                        break;

                    case '!':
                        if (Peek(1) == '=')
                        {
                            Advance();
                            Advance();
                            yield return new Token(TokenType.NotEquals, "!=", _pos - 2);
                        }
                        else
                        {
                            Advance();
                            yield return new Token(TokenType.Not, "!", _pos - 1);
                        }
                        break;

                    case '>':
                        if (Peek(1) == '=')
                        {
                            Advance(); // >
                            Advance(); // =
                            yield return new Token(TokenType.BiggerThenEquals, ">=", _pos - 2);
                        }
                        else
                        {
                            Advance();
                            yield return new Token(TokenType.Bigger, ">", _pos - 1);
                        }
                        break;

                    case '<':
                        if (Peek(1) == '=')
                        {
                            Advance(); // <
                            Advance(); // =
                            yield return new Token(TokenType.SmallerThenEquals, "<=", _pos - 2);
                        }
                        else
                        {
                            Advance();
                            yield return new Token(TokenType.Smaller, "<", _pos - 1);
                        }
                        break;

                    // NEW: C#-style logical operators. A single "&" or "|" is still an error.
                    case '&':
                        if (Peek(1) != '&')
                            throw new InvalidOperationException("Unexpected char: " + c);
                        Advance();
                        Advance();
                        yield return new Token(TokenType.And, "&&", _pos - 2);
                        break;

                    case '|':
                        if (Peek(1) != '|')
                            throw new InvalidOperationException("Unexpected char: " + c);
                        Advance();
                        Advance();
                        yield return new Token(TokenType.Or, "||", _pos - 2);
                        break;

                    // NEW: "??" (null-coalescing) and "?" / ":" (ternary)
                    case '?':
                        if (Peek(1) == '?')
                        {
                            Advance();
                            Advance();
                            yield return new Token(TokenType.NullCoalesce, "??", _pos - 2);
                        }
                        else
                            yield return Simple(TokenType.Question);
                        break;

                    case ':': yield return Simple(TokenType.Colon); break;

                    case '"':
                        yield return ReadString();
                        break;

                    case '.': yield return Simple(TokenType.Dot); break;
                    case ',': yield return Simple(TokenType.Comma); break;
                    case '(': yield return Simple(TokenType.OpenParen); break;
                    case ')': yield return Simple(TokenType.CloseParen); break;

                    // NEW: block braces and statement terminator
                    case '{': yield return Simple(TokenType.OpenBrace); break;
                    case '}': yield return Simple(TokenType.CloseBrace); break;
                    case ';': yield return Simple(TokenType.Semicolon); break;

                    default:
                        // '#' never appears in valid DSL syntax. When this Tokenizer is used to
                        // find the boundary of an inline expression embedded in template text,
                        // a directive marker right after an expression is a valid boundary.
                        if (c == '#')
                        {
                            stopped = true;
                            break;
                        }
                        throw new InvalidOperationException("Unexpected char: " + c);
                }
            }

            yield return new Token(TokenType.EndOfFile, null, _pos);
        }

        private Token Emit(Token token)
        {
            _lastTokenType = token.Type;
            return token;
        }

        private Token Simple(TokenType type)
        {
            return new Token(type, _text[_pos++].ToString(), _pos - 1);
        }

        private Token ReadString()
        {
            int start = _pos;
            _pos++; // skip opening "

            var sb = new StringBuilder();

            while (!IsEnd())
            {
                char c = Peek();

                if (c == '"')
                {
                    _pos++; // skip closing "
                    break;
                }

                // Escape
                if (c == '\\')
                {
                    _pos++;
                    char escaped = Peek();

                    // CHANGED: \n \t \r are real escapes now (before, "\n" produced the letter n).
                    // Any other escaped char (\" \\ ...) is appended as it is, like before.
                    switch (escaped)
                    {
                        case 'n': sb.Append('\n'); break;
                        case 't': sb.Append('\t'); break;
                        case 'r': sb.Append('\r'); break;
                        default: sb.Append(escaped); break;
                    }

                    _pos++;
                    continue;
                }

                sb.Append(c);
                _pos++;
            }

            return new Token(TokenType.String, sb.ToString(), start);
        }

        private Token ReadIdentifier()
        {
            int start = _pos;
            while (!IsEnd() && (char.IsLetterOrDigit(Peek()) || Peek() == '_'))
                _pos++;

            string value = _text.Substring(start, _pos - start);

            switch (value)
            {
                case "if": return new Token(TokenType.If, value, start);
                case "else": return new Token(TokenType.Else, value, start);
                //case "begin": return new Token(TokenType.Begin, value, start);
                //case "end": return new Token(TokenType.End, value, start);
                case "&&": return new Token(TokenType.And, value, start);
                case "||": return new Token(TokenType.Or, value, start);
                case "true":
                case "false": return new Token(TokenType.Boolean, value, start);
                case "null": return new Token(TokenType.Null, value, start);
            }

            return new Token(TokenType.Identifier, value, start);
        }

        private Token ReadNumber()
        {
            int start = _pos;

            while (!IsEnd() && char.IsDigit(Peek()))
                _pos++;

            // Decimal part: only consume the dot if followed by a digit, so a plain
            // "." used for member access is never swallowed by mistake.
            if (!IsEnd() && Peek() == '.' && char.IsDigit(Peek(1)))
            {
                _pos++; // consume '.'
                while (!IsEnd() && char.IsDigit(Peek()))
                    _pos++;
            }

            return new Token(TokenType.Number,
                _text.Substring(start, _pos - start), start);
        }

        private char Peek(int offset = 0)
        {
            int index = _pos + offset;
            return index >= _text.Length ? '\0' : _text[index];
        }

        private char Advance()
        {
            return _text[_pos++];
        }

        private bool IsAcceptable()
        {
            if (_lastTokenType is null) return false;

            switch (_lastTokenType.Value)
            {
                case TokenType.Identifier:
                case TokenType.Number:
                case TokenType.String:
                case TokenType.Boolean:
                case TokenType.CloseParen:
                    return true;
                default:
                    return false;
            }
        }

        private bool IsEnd() => _pos >= _text.Length;
    }
}

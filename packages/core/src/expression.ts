import { resolveVariables } from './variables.js';

type TokenType =
  'number' | 'string' | 'boolean' | 'null' | 'undefined' | 'ident' | 'op' | 'lparen' | 'rparen';

interface Token {
  type: TokenType;
  value: string;
}

const TWO_CHAR_OPS = new Set(['==', '!=', '<=', '>=', '&&', '||']);
const THREE_CHAR_OPS = new Set(['===', '!==']);
const SINGLE_CHAR_OPS = new Set(['<', '>', '!', '+', '-', '*', '/', '%']);
const WORD_OPS = new Set(['contains', 'startsWith', 'endsWith']);

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')' });
      i++;
      continue;
    }

    const three = input.slice(i, i + 3);
    if (THREE_CHAR_OPS.has(three)) {
      tokens.push({ type: 'op', value: three });
      i += 3;
      continue;
    }

    const two = input.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }

    if (SINGLE_CHAR_OPS.has(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let str = '';
      while (i < input.length && input[i] !== quote) {
        if (input[i] === '\\' && i + 1 < input.length) {
          i++;
          const esc = input[i]!;
          str += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc;
        } else {
          str += input[i]!;
        }
        i++;
      }
      if (input[i] !== quote) {
        throw new Error(`Unterminated string literal in expression: ${input}`);
      }
      i++;
      tokens.push({ type: 'string', value: str });
      continue;
    }

    if (/[0-9]/.test(ch)) {
      let num = '';
      while (i < input.length && /[0-9.]/.test(input[i]!)) {
        num += input[i]!;
        i++;
      }
      tokens.push({ type: 'number', value: num });
      continue;
    }

    if (/[A-Za-z_$]/.test(ch)) {
      let ident = '';
      while (i < input.length && /[A-Za-z0-9_.$]/.test(input[i]!)) {
        ident += input[i]!;
        i++;
      }
      if (ident === 'true' || ident === 'false') {
        tokens.push({ type: 'boolean', value: ident });
      } else if (ident === 'null') {
        tokens.push({ type: 'null', value: ident });
      } else if (ident === 'undefined') {
        tokens.push({ type: 'undefined', value: ident });
      } else if (WORD_OPS.has(ident)) {
        tokens.push({ type: 'op', value: ident });
      } else {
        tokens.push({ type: 'ident', value: ident });
      }
      continue;
    }

    throw new Error(`Unexpected character "${ch}" in expression: ${input}`);
  }

  return tokens;
}

function lookupPath(
  ident: string,
  variables: Record<string, unknown>,
  profileVariables: Record<string, unknown>,
): unknown {
  let root: unknown = variables;
  let path = ident;
  if (ident.startsWith('GlobalVariable.')) {
    root = profileVariables;
    path = ident.slice('GlobalVariable.'.length);
  } else if (ident.startsWith('vars.')) {
    root = variables;
    path = ident.slice('vars.'.length);
  }

  const parts = path.split('.').filter(Boolean);
  let cur: unknown = root;
  for (const part of parts) {
    if (
      cur !== null &&
      typeof cur === 'object' &&
      Object.prototype.hasOwnProperty.call(cur, part)
    ) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

class ExprParser {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly variables: Record<string, unknown>,
    private readonly profileVariables: Record<string, unknown>,
  ) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    const tok = this.tokens[this.pos++];
    if (!tok) throw new Error('Unexpected end of expression');
    return tok;
  }

  parse(): unknown {
    if (this.tokens.length === 0) return false;
    const val = this.parseOr();
    if (this.pos < this.tokens.length) {
      throw new Error(`Unexpected token "${this.peek()?.value}" in expression`);
    }
    return val;
  }

  private parseOr(): unknown {
    let left = this.parseAnd();
    while (this.peek()?.type === 'op' && this.peek()?.value === '||') {
      this.consume();
      const right = this.parseAnd();
      left = Boolean(left) || Boolean(right);
    }
    return left;
  }

  private parseAnd(): unknown {
    let left = this.parseEquality();
    while (this.peek()?.type === 'op' && this.peek()?.value === '&&') {
      this.consume();
      const right = this.parseEquality();
      left = Boolean(left) && Boolean(right);
    }
    return left;
  }

  private parseEquality(): unknown {
    let left = this.parseComparison();
    while (this.peek()?.type === 'op' && ['==', '!=', '===', '!=='].includes(this.peek()!.value)) {
      const op = this.consume().value;
      const right = this.parseComparison();
      switch (op) {
        case '==':
          left = String(left) === String(right) || left === right;
          break;
        case '!=':
          left = String(left) !== String(right) && left !== right;
          break;
        case '===':
          left = left === right;
          break;
        case '!==':
          left = left !== right;
          break;
      }
    }
    return left;
  }

  private parseComparison(): unknown {
    let left = this.parseAdditive();
    while (
      this.peek()?.type === 'op' &&
      ['<', '<=', '>', '>=', 'contains', 'startsWith', 'endsWith'].includes(this.peek()!.value)
    ) {
      const op = this.consume().value;
      const right = this.parseAdditive();
      switch (op) {
        case '<':
          left = Number(left) < Number(right);
          break;
        case '<=':
          left = Number(left) <= Number(right);
          break;
        case '>':
          left = Number(left) > Number(right);
          break;
        case '>=':
          left = Number(left) >= Number(right);
          break;
        case 'contains':
          left = String(left ?? '').includes(String(right ?? ''));
          break;
        case 'startsWith':
          left = String(left ?? '').startsWith(String(right ?? ''));
          break;
        case 'endsWith':
          left = String(left ?? '').endsWith(String(right ?? ''));
          break;
      }
    }
    return left;
  }

  private parseAdditive(): unknown {
    let left = this.parseMultiplicative();
    while (this.peek()?.type === 'op' && ['+', '-'].includes(this.peek()!.value)) {
      const op = this.consume().value;
      const right = this.parseMultiplicative();
      if (op === '+') {
        left =
          typeof left === 'string' || typeof right === 'string'
            ? `${String(left ?? '')}${String(right ?? '')}`
            : Number(left) + Number(right);
      } else {
        left = Number(left) - Number(right);
      }
    }
    return left;
  }

  private parseMultiplicative(): unknown {
    let left = this.parseUnary();
    while (this.peek()?.type === 'op' && ['*', '/', '%'].includes(this.peek()!.value)) {
      const op = this.consume().value;
      const right = this.parseUnary();
      if (op === '*') left = Number(left) * Number(right);
      else if (op === '/') left = Number(left) / Number(right);
      else left = Number(left) % Number(right);
    }
    return left;
  }

  private parseUnary(): unknown {
    if (this.peek()?.type === 'op' && this.peek()?.value === '!') {
      this.consume();
      return !this.parseUnary();
    }
    if (this.peek()?.type === 'op' && this.peek()?.value === '-') {
      this.consume();
      return -Number(this.parseUnary());
    }
    return this.parsePrimary();
  }

  private parsePrimary(): unknown {
    const tok = this.consume();
    switch (tok.type) {
      case 'number':
        return Number(tok.value);
      case 'string':
        return tok.value;
      case 'boolean':
        return tok.value === 'true';
      case 'null':
        return null;
      case 'undefined':
        return undefined;
      case 'ident':
        return lookupPath(tok.value, this.variables, this.profileVariables);
      case 'lparen': {
        const inner = this.parseOr();
        if (this.peek()?.type !== 'rparen') {
          throw new Error('Expected closing ")" in expression');
        }
        this.consume();
        return inner;
      }
      default:
        throw new Error(`Unexpected token "${tok.value}" in expression`);
    }
  }
}

function interpolateOutsideQuotes(
  expression: string,
  variables: Record<string, unknown>,
  profileVariables: Record<string, unknown>,
): string {
  let out = '';
  let i = 0;
  while (i < expression.length) {
    const ch = expression[i]!;
    if (ch === '"' || ch === "'") {
      const quote = ch;
      out += ch;
      i++;
      while (i < expression.length) {
        const c = expression[i]!;
        out += c;
        i++;
        if (c === '\\' && i < expression.length) {
          out += expression[i]!;
          i++;
          continue;
        }
        if (c === quote) break;
      }
      continue;
    }
    if (ch === '$' && expression[i + 1] === '{') {
      const match = /^\$\{([A-Za-z0-9_]+)\}/.exec(expression.slice(i));
      if (match?.[1]) {
        const key = match[1];
        const val = Object.prototype.hasOwnProperty.call(variables, key)
          ? variables[key]
          : profileVariables[key];
        if (typeof val === 'string') out += JSON.stringify(val);
        else if (typeof val === 'number' || typeof val === 'boolean') out += String(val);
        else if (val === null) out += 'null';
        else if (val === undefined) out += 'undefined';
        else out += JSON.stringify(String(val));
        i += match[0].length;
        continue;
      }
    }
    out += ch;
    i++;
  }
  return out;
}

export function evaluateExpression(
  expression: string,
  variables: Record<string, unknown>,
  profileVariables: Record<string, unknown> = variables,
): unknown {
  const preResolved = interpolateOutsideQuotes(expression, variables, profileVariables);
  const mergedVars =
    profileVariables === variables ? variables : { ...profileVariables, ...variables };
  const tokens = tokenize(preResolved).map((t) =>
    t.type === 'string' ? { ...t, value: String(resolveVariables(t.value, mergedVars)) } : t,
  );
  return new ExprParser(tokens, variables, profileVariables).parse();
}

export function evaluateCondition(
  condition: string,
  variables: Record<string, unknown>,
  profileVariables: Record<string, unknown> = variables,
): boolean {
  return Boolean(evaluateExpression(condition, variables, profileVariables));
}

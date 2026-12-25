import type { TestCase, TestStep } from '@skena/schema';

const VALID_IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function hasManualDslCondition(cond: string): boolean {
  if (/\$\{[A-Za-z0-9_]+\}/.test(cond)) return true;
  let outsideQuotes = '';
  let i = 0;
  while (i < cond.length) {
    const ch = cond[i]!;
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch;
      i++;
      while (i < cond.length) {
        if (cond[i] === '\\') {
          i += 2;
          continue;
        }
        if (cond[i] === q) {
          i++;
          break;
        }
        i++;
      }
      outsideQuotes += ' ';
      continue;
    }
    outsideQuotes += ch;
    i++;
  }
  return /\b(?:contains|startsWith|endsWith)\b/.test(outsideQuotes);
}

function formatScriptCondition(raw: unknown, fallback: string): string {
  const cond = String(raw ?? '').trim();
  if (!cond) return fallback;
  return hasManualDslCondition(cond) ? `cond(${JSON.stringify(cond)})` : cond;
}

function unwrapScriptCondition(raw: string): string {
  const trimmed = raw.trim();
  const match = /^cond\s*\(([\s\S]+)\)$/.exec(trimmed);
  return match?.[1] ? String(parseJsLiteral(match[1])) : trimmed;
}

function formatJsValue(val: unknown): string {
  return JSON.stringify(val);
}

function formatObjectInline(obj: Record<string, unknown>): string {
  const entries = Object.entries(obj).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return '{}';
  return `{ ${entries.map(([k, v]) => `${VALID_IDENT_RE.test(k) ? k : JSON.stringify(k)}: ${formatJsValue(v)}`).join(', ')} }`;
}

function serializeStepList(steps: readonly TestStep[], indent: string): string[] {
  const lines: string[] = [];

  for (const s of steps) {
    const meta: Record<string, unknown> = { id: s.id };
    if (s.description) meta.description = s.description;
    if (!s.enabled) meta.enabled = false;
    if (s.continueOnFailure) meta.continueOnFailure = true;

    if (s.keyword === 'setVariable' && s.enabled && !s.continueOnFailure) {
      const name = String(s.args.name ?? 'var1');
      const lhs = VALID_IDENT_RE.test(name) ? `vars.${name}` : `vars[${JSON.stringify(name)}]`;
      lines.push(`${indent}${lhs} = ${formatJsValue(s.args.value ?? '')};`);
      continue;
    }

    if (s.keyword === 'if' && s.enabled) {
      const cond = formatScriptCondition(s.args.condition, 'true');
      lines.push(`${indent}if (${cond}) {`);
      lines.push(...serializeStepList(s.steps ?? [], `${indent}  `));
      if (s.elseSteps && s.elseSteps.length > 0) {
        lines.push(`${indent}} else {`);
        lines.push(...serializeStepList(s.elseSteps, `${indent}  `));
      }
      lines.push(`${indent}}`);
      continue;
    }

    if (s.keyword === 'for' && s.enabled) {
      const variable = String(s.args.variable ?? 'i');
      if (s.args.items !== undefined && s.args.items !== '') {
        const itemsVal =
          typeof s.args.items === 'string'
            ? s.args.items.split(',').map((v) => v.trim())
            : s.args.items;
        lines.push(`${indent}for (const ${variable} of ${formatJsValue(itemsVal)}) {`);
      } else {
        const start = Number(s.args.start ?? 0);
        const end = Number(s.args.end ?? 3);
        const step = Number(s.args.step ?? 1) || 1;
        lines.push(
          `${indent}for (let ${variable} = ${start}; ${variable} < ${end}; ${variable} += ${step}) {`,
        );
      }
      lines.push(...serializeStepList(s.steps ?? [], `${indent}  `));
      lines.push(`${indent}}`);
      continue;
    }

    if (s.keyword === 'while' && s.enabled) {
      const cond = formatScriptCondition(s.args.condition, 'false');
      lines.push(`${indent}while (${cond}) {`);
      lines.push(...serializeStepList(s.steps ?? [], `${indent}  `));
      lines.push(`${indent}}`);
      continue;
    }

    if (s.keyword === 'try' && s.enabled) {
      const errVar = String(s.args.errorVar ?? 'lastError');
      lines.push(`${indent}try {`);
      lines.push(...serializeStepList(s.steps ?? [], `${indent}  `));
      if (s.catchSteps && s.catchSteps.length > 0) {
        lines.push(`${indent}} catch (${errVar}) {`);
        lines.push(...serializeStepList(s.catchSteps, `${indent}  `));
      }
      if (s.finallySteps && s.finallySteps.length > 0) {
        lines.push(`${indent}} finally {`);
        lines.push(...serializeStepList(s.finallySteps, `${indent}  `));
      }
      lines.push(`${indent}}`);
      continue;
    }

    if (s.keyword === 'callTestCase' && s.enabled && !s.continueOnFailure) {
      const tcRef = String(s.args.testCase ?? '');
      const params =
        typeof s.args.params === 'string'
          ? s.args.params
          : formatObjectInline((s.args.params as Record<string, unknown> | undefined) ?? {});
      const outputs =
        s.args.outputs !== undefined
          ? `, ${typeof s.args.outputs === 'string' ? JSON.stringify(s.args.outputs) : formatObjectInline(s.args.outputs as Record<string, unknown>)}`
          : '';
      lines.push(`${indent}await callTestCase(${JSON.stringify(tcRef)}, ${params}${outputs});`);
      continue;
    }

    lines.push(
      `${indent}await step(${JSON.stringify(s.keyword)}, ${formatObjectInline(s.args)}, ${formatObjectInline(meta)});`,
    );
  }

  return lines;
}

export function stepsToTypeScript(testCase: TestCase): string {
  const bodyLines = serializeStepList(testCase.steps, '  ');
  const usesCond = bodyLines.some((l) => /\bcond\(/.test(l));
  const destructured = usesCond
    ? '{ step, callTestCase, cond, vars, GlobalVariable }'
    : '{ step, callTestCase, vars, GlobalVariable }';
  const header = [
    `// @skena-case id=${JSON.stringify(testCase.id)} name=${JSON.stringify(testCase.name)}`,
    `import type { SkenaScriptApi } from '@skena/core';`,
    '',
    `export default async function run(${destructured}: SkenaScriptApi) {`,
    '  void GlobalVariable;',
  ];
  return `${[...header, ...bodyLines, '}'].join('\n')}\n`;
}

// --- Recursive-descent TypeScript -> TestStep[] parser (browser-safe, zero eval) ---

class ScriptParser {
  private pos = 0;
  private counter = 0;

  constructor(private readonly src: string) {}

  private nextId(prefix = 'step'): string {
    this.counter += 1;
    return `${prefix}-${this.counter}`;
  }

  private skipWsAndComments(): void {
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos]!;
      if (/\s/.test(ch)) {
        this.pos++;
        continue;
      }
      if (ch === '/' && this.src[this.pos + 1] === '/') {
        this.pos += 2;
        while (this.pos < this.src.length && this.src[this.pos] !== '\n') this.pos++;
        continue;
      }
      if (ch === '/' && this.src[this.pos + 1] === '*') {
        this.pos += 2;
        while (
          this.pos + 1 < this.src.length &&
          !(this.src[this.pos] === '*' && this.src[this.pos + 1] === '/')
        ) {
          this.pos++;
        }
        this.pos += 2;
        continue;
      }
      break;
    }
  }

  private peekWord(): string {
    this.skipWsAndComments();
    const m = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(this.src.slice(this.pos));
    return m ? m[0] : '';
  }

  private readBalanced(openCh: string, closeCh: string): string {
    this.skipWsAndComments();
    if (this.src[this.pos] !== openCh) {
      throw new Error(`Expected "${openCh}" at offset ${this.pos}`);
    }
    this.pos++;
    const start = this.pos;
    let depth = 1;
    while (this.pos < this.src.length && depth > 0) {
      const ch = this.src[this.pos]!;
      if (ch === '"' || ch === "'" || ch === '`') {
        this.skipString(ch);
        continue;
      }
      if (ch === '/' && this.src[this.pos + 1] === '/') {
        while (this.pos < this.src.length && this.src[this.pos] !== '\n') this.pos++;
        continue;
      }
      if (ch === '/' && this.src[this.pos + 1] === '*') {
        this.pos += 2;
        while (
          this.pos + 1 < this.src.length &&
          !(this.src[this.pos] === '*' && this.src[this.pos + 1] === '/')
        ) {
          this.pos++;
        }
        this.pos += 2;
        continue;
      }
      if (ch === openCh) depth++;
      else if (ch === closeCh) depth--;
      if (depth > 0) this.pos++;
    }
    if (depth !== 0) {
      throw new Error(`Unclosed "${openCh}"`);
    }
    const content = this.src.slice(start, this.pos);
    this.pos++; // consume closeCh
    return content;
  }

  private skipString(quote: string): void {
    this.pos++;
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos]!;
      if (ch === '\\') {
        this.pos += 2;
        continue;
      }
      if (ch === quote) {
        this.pos++;
        return;
      }
      this.pos++;
    }
  }

  private readUntilSemicolon(): string {
    const start = this.pos;
    let paren = 0;
    let brace = 0;
    let bracket = 0;
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos]!;
      if (ch === '"' || ch === "'" || ch === '`') {
        this.skipString(ch);
        continue;
      }
      if (ch === '(') paren++;
      else if (ch === ')') paren--;
      else if (ch === '{') brace++;
      else if (ch === '}') {
        if (brace === 0) break;
        brace--;
      } else if (ch === '[') bracket++;
      else if (ch === ']') bracket--;
      else if (ch === ';' && paren === 0 && brace === 0 && bracket === 0) {
        const res = this.src.slice(start, this.pos);
        this.pos++;
        return res.trim();
      }
      this.pos++;
    }
    return this.src.slice(start, this.pos).trim();
  }

  parseRoot(): TestStep[] {
    this.skipWsAndComments();
    // Skip leading import statements
    while (this.peekWord() === 'import') {
      this.readUntilSemicolon();
      this.skipWsAndComments();
    }

    // If wrapped in `export default async function run(...) { ... }`, unwrap body
    const rest = this.src.slice(this.pos);
    const fnMatch =
      /^export\s+default\s+(?:async\s+)?function(?:\s+[A-Za-z_$][A-Za-z0-9_$]*)?\s*\([^)]*\)\s*/.exec(
        rest,
      );
    if (fnMatch) {
      this.pos += fnMatch[0].length;
      const body = this.readBalanced('{', '}');
      return new ScriptParser(body).parseBlock();
    }

    return this.parseBlock();
  }

  parseBlock(): TestStep[] {
    const steps: TestStep[] = [];
    while (this.pos < this.src.length) {
      this.skipWsAndComments();
      if (this.pos >= this.src.length) break;
      if (this.src[this.pos] === ';') {
        this.pos++;
        continue;
      }

      const word = this.peekWord();
      if (word === 'void') {
        this.readUntilSemicolon();
        continue;
      }

      if (word === 'if') {
        this.pos += 2;
        const condition = unwrapScriptCondition(this.readBalanced('(', ')'));
        const thenBody = this.readBalanced('{', '}');
        const thenSteps = this.parseSubBlock(thenBody);
        let elseSteps: TestStep[] | undefined;
        this.skipWsAndComments();
        if (this.peekWord() === 'else') {
          this.pos += 4;
          const elseBody = this.readBalanced('{', '}');
          elseSteps = this.parseSubBlock(elseBody);
        }
        steps.push({
          id: this.nextId('if'),
          keyword: 'if',
          args: { condition },
          enabled: true,
          continueOnFailure: false,
          steps: thenSteps,
          ...(elseSteps ? { elseSteps } : {}),
        });
        continue;
      }

      if (word === 'for') {
        this.pos += 3;
        const header = this.readBalanced('(', ')').trim();
        const body = this.readBalanced('{', '}');
        const bodySteps = this.parseSubBlock(body);

        const ofMatch = /^(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s+of\s+([\s\S]+)$/.exec(
          header,
        );
        const rangeMatch =
          /^let\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(-?\d+)\s*;\s*\1\s*<\s*(-?\d+)\s*;\s*\1\s*(?:\+=\s*(-?\d+)|\+\+)\s*$/.exec(
            header,
          );

        if (ofMatch) {
          const items = parseJsLiteral(ofMatch[2]!.trim());
          steps.push({
            id: this.nextId('for'),
            keyword: 'for',
            args: { variable: ofMatch[1]!, items },
            enabled: true,
            continueOnFailure: false,
            steps: bodySteps,
          });
        } else if (rangeMatch) {
          steps.push({
            id: this.nextId('for'),
            keyword: 'for',
            args: {
              variable: rangeMatch[1]!,
              start: Number(rangeMatch[2]),
              end: Number(rangeMatch[3]),
              step: rangeMatch[4] ? Number(rangeMatch[4]) : 1,
            },
            enabled: true,
            continueOnFailure: false,
            steps: bodySteps,
          });
        } else {
          throw new Error(
            `Loop "for (${header})" memakai sintaks kustom — jalankan langsung di Script Mode.`,
          );
        }
        continue;
      }

      if (word === 'while') {
        this.pos += 5;
        const condition = unwrapScriptCondition(this.readBalanced('(', ')'));
        const body = this.readBalanced('{', '}');
        steps.push({
          id: this.nextId('while'),
          keyword: 'while',
          args: { condition },
          enabled: true,
          continueOnFailure: false,
          steps: this.parseSubBlock(body),
        });
        continue;
      }

      if (word === 'try') {
        this.pos += 3;
        const tryBody = this.readBalanced('{', '}');
        let errorVar = 'lastError';
        let catchSteps: TestStep[] | undefined;
        let finallySteps: TestStep[] | undefined;

        this.skipWsAndComments();
        if (this.peekWord() === 'catch') {
          this.pos += 5;
          this.skipWsAndComments();
          if (this.src[this.pos] === '(') {
            const rawVar = this.readBalanced('(', ')').trim();
            if (rawVar) errorVar = rawVar.split(':')[0]!.trim();
          }
          catchSteps = this.parseSubBlock(this.readBalanced('{', '}'));
        }

        this.skipWsAndComments();
        if (this.peekWord() === 'finally') {
          this.pos += 7;
          finallySteps = this.parseSubBlock(this.readBalanced('{', '}'));
        }

        steps.push({
          id: this.nextId('try'),
          keyword: 'try',
          args: { errorVar },
          enabled: true,
          continueOnFailure: false,
          steps: this.parseSubBlock(tryBody),
          ...(catchSteps ? { catchSteps } : {}),
          ...(finallySteps ? { finallySteps } : {}),
        });
        continue;
      }

      const stmt = this.readUntilSemicolon();
      if (!stmt) continue;

      // `vars.x = value` or `vars['x'] = value`
      const varAssign =
        /^vars(?:\.([A-Za-z_$][A-Za-z0-9_$]*)|\[(['"`])([^'"`]+)\2\])\s*=\s*([\s\S]+)$/.exec(stmt);
      if (varAssign) {
        const varName = varAssign[1] ?? varAssign[3]!;
        const value = parseJsLiteral(varAssign[4]!.trim());
        steps.push({
          id: this.nextId('step'),
          keyword: 'setVariable',
          args: { name: varName, value },
          enabled: true,
          continueOnFailure: false,
        });
        continue;
      }

      // `await step('keyword', { ... }, { ... })`
      const stepMatch = /^(?:await\s+)?step\s*\(([\s\S]+)\)$/.exec(stmt);
      if (stepMatch) {
        const argParts = splitTopLevelArgs(stepMatch[1]!);
        const keyword = String(parseJsLiteral(argParts[0] ?? '""'));
        const argsObj = argParts[1] ? (parseJsLiteral(argParts[1]) as Record<string, unknown>) : {};
        const optsObj = argParts[2] ? (parseJsLiteral(argParts[2]) as Record<string, unknown>) : {};
        steps.push({
          id: typeof optsObj.id === 'string' && optsObj.id ? optsObj.id : this.nextId('step'),
          keyword,
          args: argsObj && typeof argsObj === 'object' ? argsObj : {},
          description: typeof optsObj.description === 'string' ? optsObj.description : undefined,
          enabled: optsObj.enabled === false ? false : true,
          continueOnFailure: Boolean(optsObj.continueOnFailure),
        });
        continue;
      }

      // `await callTestCase('Test Cases/sub.tc.json', { ... }, { ... })`
      const callMatch = /^(?:await\s+)?callTestCase\s*\(([\s\S]+)\)$/.exec(stmt);
      if (callMatch) {
        const argParts = splitTopLevelArgs(callMatch[1]!);
        const testCase = String(parseJsLiteral(argParts[0] ?? '""'));
        const params = argParts[1] ? parseJsLiteral(argParts[1]) : {};
        const outputs = argParts[2] ? parseJsLiteral(argParts[2]) : undefined;
        steps.push({
          id: this.nextId('call'),
          keyword: 'callTestCase',
          args: {
            testCase,
            params,
            ...(outputs !== undefined ? { outputs } : {}),
          },
          enabled: true,
          continueOnFailure: false,
        });
        continue;
      }

      throw new Error(
        `Statement "${stmt.slice(0, 60)}" memakai kode TypeScript kustom — tetap jalankan langsung di Script Mode.`,
      );
    }
    return steps;
  }

  private parseSubBlock(body: string): TestStep[] {
    const child = new ScriptParser(body);
    child.counter = this.counter;
    const result = child.parseBlock();
    this.counter = child.counter;
    return result;
  }
}

function splitTopLevelArgs(input: string): string[] {
  const parts: string[] = [];
  let start = 0;
  let paren = 0;
  let brace = 0;
  let bracket = 0;
  let quote: string | null = null;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '(') paren++;
    else if (ch === ')') paren--;
    else if (ch === '{') brace++;
    else if (ch === '}') brace--;
    else if (ch === '[') bracket++;
    else if (ch === ']') bracket--;
    else if (ch === ',' && paren === 0 && brace === 0 && bracket === 0) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = input.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

/**
 * Safely parses JS object/array/primitive literals (single-quoted strings & unquoted object keys)
 * into plain JS values without using eval or new Function.
 */
function parseJsLiteral(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (trimmed === 'undefined') return undefined;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);

  // Convert single-quoted strings and unquoted keys to valid JSON
  let json = '';
  let i = 0;
  while (i < trimmed.length) {
    const ch = trimmed[i]!;
    if (ch === '"') {
      json += ch;
      i++;
      while (i < trimmed.length) {
        const c = trimmed[i]!;
        json += c;
        i++;
        if (c === '\\' && i < trimmed.length) {
          json += trimmed[i]!;
          i++;
          continue;
        }
        if (c === '"') break;
      }
      continue;
    }
    if (ch === "'" || ch === '`') {
      const q = ch;
      json += '"';
      i++;
      while (i < trimmed.length) {
        const c = trimmed[i]!;
        i++;
        if (c === '\\' && i < trimmed.length) {
          const next = trimmed[i]!;
          i++;
          json += next === "'" ? "'" : `\\${next}`;
          continue;
        }
        if (c === q) break;
        if (c === '"') json += '\\"';
        else if (c === '\n') json += '\\n';
        else json += c;
      }
      json += '"';
      continue;
    }
    // Quote unquoted object keys like `{ objectId: 'btn' }`
    if ((ch === '{' || ch === ',') && i + 1 < trimmed.length) {
      json += ch;
      i++;
      while (i < trimmed.length && /\s/.test(trimmed[i]!)) {
        json += trimmed[i]!;
        i++;
      }
      const keyMatch = /^([A-Za-z_$][A-Za-z0-9_$]*)\s*:/.exec(trimmed.slice(i));
      if (keyMatch) {
        json += `${JSON.stringify(keyMatch[1])}:`;
        i += keyMatch[0].length;
      }
      continue;
    }
    json += ch;
    i++;
  }

  // Strip trailing commas before } or ]
  json = json.replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(json);
  } catch {
    throw new Error(`Cannot parse literal value: ${trimmed.slice(0, 60)}`);
  }
}

export type ParseScriptResult = { ok: true; steps: TestStep[] } | { ok: false; error: string };

export function typeScriptToSteps(source: string): ParseScriptResult {
  try {
    const steps = new ScriptParser(source).parseRoot();
    return { ok: true, steps };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

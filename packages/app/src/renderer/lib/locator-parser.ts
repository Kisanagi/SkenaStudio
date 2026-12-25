import type { SelectorCandidate, SelectorType } from '@skena/schema';

export interface ParsedLocator {
  type: SelectorType;
  value: string;
  selector: string;
}

const QUOTED = `(['"])((?:\\\\.|(?!\\1).)*)\\1`;

function unescapeQuotes(s: string): string {
  return s.replace(/\\(['"])/g, '$1');
}

function escapeDoubleQuotes(s: string): string {
  return s.replace(/"/g, '\\"');
}

function toPlaywrightSelector(type: SelectorType, value: string): string {
  switch (type) {
    case 'role':
      return `role=${value}`;
    case 'text':
      return `text=${value}`;
    case 'testid':
      return `[data-testid="${escapeDoubleQuotes(value)}"]`;
    case 'placeholder':
      return `[placeholder="${escapeDoubleQuotes(value)}"]`;
    case 'label':
      return `label=${value}`;
    case 'id':
      return `[id="${escapeDoubleQuotes(value)}"]`;
    case 'xpath':
      return value.startsWith('xpath=') ? value : `xpath=${value}`;
    case 'css':
      return value;
  }
}

export function parsePlaywrightLocator(raw: string): ParsedLocator | null {
  const input = raw.trim().replace(/^await\s+/, '');
  if (!/(?:^|\.)(?:get_by_|getBy|locator\s*\()/i.test(input)) {
    return null;
  }

  const roleRe = new RegExp(
    `(?:get_by_role|getByRole)\\s*\\(\\s*${QUOTED}(?:\\s*,\\s*(?:\\{[^}]*?\\bname\\s*:\\s*${QUOTED}[^}]*\\}|name\\s*=\\s*${QUOTED}))?[^)]*\\)`,
  );
  const roleMatch = roleRe.exec(input);
  if (roleMatch?.[2]) {
    const role = unescapeQuotes(roleMatch[2]);
    const name = roleMatch[4] ?? roleMatch[6];
    const value = name ? `${role}[name="${escapeDoubleQuotes(unescapeQuotes(name))}"]` : role;
    return { type: 'role', value, selector: toPlaywrightSelector('role', value) };
  }

  const singleArgMap: Array<{ re: RegExp; type: SelectorType }> = [
    { re: new RegExp(`(?:get_by_text|getByText)\\s*\\(\\s*${QUOTED}`), type: 'text' },
    { re: new RegExp(`(?:get_by_test_id|getByTestId)\\s*\\(\\s*${QUOTED}`), type: 'testid' },
    { re: new RegExp(`(?:get_by_label|getByLabel)\\s*\\(\\s*${QUOTED}`), type: 'label' },
    {
      re: new RegExp(`(?:get_by_placeholder|getByPlaceholder)\\s*\\(\\s*${QUOTED}`),
      type: 'placeholder',
    },
  ];

  for (const { re, type } of singleArgMap) {
    const m = re.exec(input);
    if (m?.[2]) {
      const value = unescapeQuotes(m[2]);
      return { type, value, selector: toPlaywrightSelector(type, value) };
    }
  }

  const locRe = new RegExp(`\\.locator\\s*\\(\\s*${QUOTED}`);
  const locMatch = locRe.exec(input);
  if (locMatch?.[2]) {
    const inner = unescapeQuotes(locMatch[2]);
    const isXpath = inner.startsWith('xpath=') || inner.startsWith('//') || inner.startsWith('(');
    const type: SelectorType = isXpath ? 'xpath' : 'css';
    const value = inner.startsWith('xpath=') ? inner.slice(6) : inner;
    return { type, value, selector: toPlaywrightSelector(type, value) };
  }

  return null;
}

export function validateSelectorString(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/(?:^|\.)(?:get_by_|getBy|locator\s*\()/i.test(trimmed)) {
    return 'Format kode Playwright terdeteksi — gunakan string selector (mis. role=button[name="..."], text=..., atau CSS).';
  }
  return null;
}

export function mergeRepickedSelectors(
  existing: SelectorCandidate[],
  incoming: SelectorCandidate[],
): SelectorCandidate[] {
  const seen = new Set(incoming.map((s) => `${s.type}:${s.value}`));
  const fallbacks = existing
    .filter((s) => s.value.trim() && !seen.has(`${s.type}:${s.value}`))
    .map((s) => ({ ...s, score: Math.min(s.score, 0.45) }));
  return [...incoming, ...fallbacks];
}

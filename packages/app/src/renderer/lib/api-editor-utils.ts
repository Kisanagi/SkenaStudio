import type { ApiAuth, ApiRequest, HttpMethod } from '@skena/schema';

export type BodyMode = 'none' | 'json' | 'form-urlencoded' | 'xml' | 'text';

export interface KeyValueRow {
  key: string;
  value: string;
}

const VALID_METHODS = new Set<HttpMethod>([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
]);

export function findHeaderKeyCaseInsensitive(
  headers: Record<string, string>,
  target: string,
): string | undefined {
  const lower = target.toLowerCase();
  return Object.keys(headers).find((k) => k.toLowerCase() === lower);
}

export function getHeaderValue(
  headers: Record<string, string>,
  target: string,
): string | undefined {
  const key = findHeaderKeyCaseInsensitive(headers, target);
  return key ? headers[key] : undefined;
}

export function setHeaderCaseInsensitive(
  headers: Record<string, string>,
  name: string,
  value: string,
): Record<string, string> {
  const next = { ...headers };
  const existing = findHeaderKeyCaseInsensitive(next, name);
  if (existing && existing !== name) {
    delete next[existing];
  }
  next[name] = value;
  return next;
}

export function isValidJsonBody(body: string | undefined): boolean {
  if (!body) return false;
  const trimmed = body.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return false;
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

export function inferBodyMode(req: ApiRequest): BodyMode {
  const ct = (getHeaderValue(req.headers, 'Content-Type') ?? '').toLowerCase();
  if (ct.includes('application/x-www-form-urlencoded')) return 'form-urlencoded';
  if (ct.includes('json')) return 'json';
  if (ct.includes('xml') || req.protocol === 'soap') return 'xml';
  if (ct.includes('text/plain')) return 'text';
  if (!req.body || !req.body.trim()) return 'none';
  if (isValidJsonBody(req.body)) return 'json';
  if (req.body.trim().startsWith('<')) return 'xml';
  return 'text';
}

export function contentTypeForBodyMode(
  mode: BodyMode,
  protocol: ApiRequest['protocol'],
): string | null {
  switch (mode) {
    case 'json':
      return 'application/json';
    case 'form-urlencoded':
      return 'application/x-www-form-urlencoded';
    case 'xml':
      return protocol === 'soap' ? 'text/xml; charset=utf-8' : 'application/xml';
    case 'text':
      return 'text/plain';
    case 'none':
      return null;
  }
}

export function parseQueryParamsFromUrl(url: string): KeyValueRow[] {
  const qIndex = url.indexOf('?');
  if (qIndex === -1) return [];
  const hashIndex = url.indexOf('#', qIndex);
  const queryPart = hashIndex === -1 ? url.slice(qIndex + 1) : url.slice(qIndex + 1, hashIndex);
  if (!queryPart) return [];

  return queryPart
    .split('&')
    .filter((pair) => pair.length > 0)
    .map((pair) => {
      const eqIndex = pair.indexOf('=');
      if (eqIndex === -1) {
        return { key: safeDecode(pair), value: '' };
      }
      return {
        key: safeDecode(pair.slice(0, eqIndex)),
        value: safeDecode(pair.slice(eqIndex + 1)),
      };
    });
}

export function buildUrlWithQueryParams(url: string, rows: KeyValueRow[]): string {
  const qIndex = url.indexOf('?');
  const hashIndex = url.indexOf('#');
  const base =
    qIndex !== -1 ? url.slice(0, qIndex) : hashIndex !== -1 ? url.slice(0, hashIndex) : url;
  const hash = hashIndex !== -1 ? url.slice(hashIndex) : '';

  const activeRows = rows.filter((r) => r.key.trim().length > 0 || r.value.length > 0);
  if (activeRows.length === 0) return `${base}${hash}`;

  const query = activeRows
    .map((r) => {
      const encodedKey = encodePreservingVariables(r.key);
      const encodedVal = encodePreservingVariables(r.value);
      return `${encodedKey}=${encodedVal}`;
    })
    .join('&');

  return `${base}?${query}${hash}`;
}

export function parseFormUrlEncoded(body: string | undefined): KeyValueRow[] {
  if (!body || !body.trim()) return [];
  return body
    .split('&')
    .filter((pair) => pair.length > 0)
    .map((pair) => {
      const eqIndex = pair.indexOf('=');
      if (eqIndex === -1) {
        return { key: safeDecode(pair.replace(/\+/g, ' ')), value: '' };
      }
      return {
        key: safeDecode(pair.slice(0, eqIndex).replace(/\+/g, ' ')),
        value: safeDecode(pair.slice(eqIndex + 1).replace(/\+/g, ' ')),
      };
    });
}

export function serializeFormUrlEncoded(rows: KeyValueRow[]): string {
  return rows
    .filter((r) => r.key.trim().length > 0 || r.value.length > 0)
    .map((r) => `${encodePreservingVariables(r.key)}=${encodePreservingVariables(r.value)}`)
    .join('&');
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function encodePreservingVariables(value: string): string {
  return value
    .split(/(\$\{[^}]+\})/)
    .map((part) => (/^\$\{[^}]+\}$/.test(part) ? part : encodeURIComponent(part)))
    .join('');
}

function tokenizeShellCommand(input: string): string[] {
  // Handle multiline backslash continuations
  const normalized = input.replace(/\\\r?\n/g, ' ').trim();
  const tokens: string[] = [];
  let current = '';
  let quote: "'" | '"' | null = null;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i]!;
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < normalized.length) {
        current += normalized[++i]!;
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else if (ch === '\\' && i + 1 < normalized.length) {
      current += normalized[++i]!;
    } else {
      current += ch;
    }
  }
  if (current.length > 0) tokens.push(current);
  return tokens;
}

export interface ParsedCurlResult {
  url: string;
  method?: HttpMethod;
  headers: Record<string, string>;
  body?: string;
  auth?: ApiAuth;
}

/**
 * Parses a pasted `curl ...` command into Skena API request fields.
 * Returns null if the input does not look like a curl command.
 */
export function parseCurlCommand(raw: string): ParsedCurlResult | null {
  const trimmed = raw.trim();
  if (!/^curl(\.exe)?\s+/i.test(trimmed)) return null;

  const tokens = tokenizeShellCommand(trimmed);
  if (tokens.length < 2) return null;

  let url = '';
  let method: HttpMethod | undefined;
  const headers: Record<string, string> = {};
  const dataParts: string[] = [];
  let auth: ApiAuth | undefined;
  let isJsonFlag = false;

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i]!;
    if ((token === '-X' || token === '--request') && i + 1 < tokens.length) {
      const candidate = tokens[++i]!.toUpperCase() as HttpMethod;
      if (VALID_METHODS.has(candidate)) method = candidate;
      continue;
    }
    if ((token === '-H' || token === '--header') && i + 1 < tokens.length) {
      const headerLine = tokens[++i]!;
      const colonIdx = headerLine.indexOf(':');
      if (colonIdx > 0) {
        const key = headerLine.slice(0, colonIdx).trim();
        const val = headerLine.slice(colonIdx + 1).trim();
        if (key.toLowerCase() === 'authorization' && /^bearer\s+/i.test(val)) {
          auth = { type: 'bearer', token: val.replace(/^bearer\s+/i, '').trim() };
        } else {
          headers[key] = val;
        }
      }
      continue;
    }
    if (
      (token === '-d' ||
        token === '--data' ||
        token === '--data-raw' ||
        token === '--data-binary' ||
        token === '--data-urlencode' ||
        token === '--json') &&
      i + 1 < tokens.length
    ) {
      if (token === '--json') isJsonFlag = true;
      dataParts.push(tokens[++i]!);
      continue;
    }
    if ((token === '-u' || token === '--user') && i + 1 < tokens.length) {
      const creds = tokens[++i]!;
      const sep = creds.indexOf(':');
      auth = {
        type: 'basic',
        username: sep === -1 ? creds : creds.slice(0, sep),
        password: sep === -1 ? '' : creds.slice(sep + 1),
      };
      continue;
    }
    if (token === '--url' && i + 1 < tokens.length) {
      url = tokens[++i]!;
      continue;
    }
    if (!token.startsWith('-') && !url && /^(https?:\/\/|\$\{)/i.test(token)) {
      url = token;
    }
  }

  if (!url) return null;

  const body = dataParts.length > 0 ? dataParts.join('&') : undefined;
  if (!method && body !== undefined) {
    method = 'POST';
  }
  if (isJsonFlag && !findHeaderKeyCaseInsensitive(headers, 'Content-Type')) {
    headers['Content-Type'] = 'application/json';
  }

  return { url, method, headers, body, auth };
}

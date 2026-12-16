import { resolveVariables } from '@skena/core';
import type { ApiRequest } from '@skena/schema';
import { XMLParser } from 'fast-xml-parser';

export interface ApiResponseData {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string;
  json?: unknown;
  xml?: unknown;
  durationMs: number;
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
});

export async function executeApiRequest(
  request: ApiRequest,
  variables: Record<string, unknown> = {},
): Promise<ApiResponseData> {
  const resolved = resolveVariables(request, variables);
  const headers: Record<string, string> = { ...resolved.headers };

  if (resolved.auth.type === 'bearer' && resolved.auth.token) {
    headers['Authorization'] = `Bearer ${resolved.auth.token}`;
  } else if (resolved.auth.type === 'basic') {
    const encoded = Buffer.from(
      `${resolved.auth.username}:${resolved.auth.password}`,
      'utf-8',
    ).toString('base64');
    headers['Authorization'] = `Basic ${encoded}`;
  } else if (resolved.auth.type === 'apiKey') {
    headers[resolved.auth.headerName] = resolved.auth.value;
  }

  const hasContentType = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type');
  if (resolved.protocol === 'soap' && !hasContentType) {
    headers['Content-Type'] = 'text/xml; charset=utf-8';
  } else if (
    resolved.protocol === 'rest' &&
    !hasContentType &&
    !['GET', 'HEAD'].includes(resolved.method) &&
    resolved.body
  ) {
    const trimmedBody = resolved.body.trim();
    if (trimmedBody.startsWith('{') || trimmedBody.startsWith('[')) {
      try {
        JSON.parse(trimmedBody);
        headers['Content-Type'] = 'application/json';
      } catch {
        // Leave Content-Type unset for non-JSON payloads.
      }
    }
  }

  const start = Date.now();
  const response = await fetch(resolved.url, {
    method: resolved.method,
    headers,
    body: ['GET', 'HEAD'].includes(resolved.method) ? undefined : resolved.body,
    signal: AbortSignal.timeout(30_000),
  });
  const body = await response.text();
  const durationMs = Date.now() - start;

  const resHeaders: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    resHeaders[key] = value;
  });

  let json: unknown;
  let xml: unknown;
  const contentType = (resHeaders['content-type'] ?? '').toLowerCase();

  if (contentType.includes('json') || body.trim().startsWith('{') || body.trim().startsWith('[')) {
    try {
      json = JSON.parse(body);
    } catch {
      // Not valid JSON.
    }
  }

  if (contentType.includes('xml') || body.trim().startsWith('<')) {
    try {
      xml = xmlParser.parse(body);
    } catch {
      // Not valid XML.
    }
  }

  return {
    status: response.status,
    statusText: response.statusText,
    headers: resHeaders,
    body,
    json,
    xml,
    durationMs,
  };
}

export function evaluatePath(root: unknown, rawPath: string): unknown {
  const cleaned = rawPath.trim().replace(/^\$\.?/, '');
  if (!cleaned) return root;

  const tokens: Array<string | number> = [];
  const regex = /([^.[\]]+)|\[(\d+)\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    if (match[1] !== undefined) tokens.push(match[1]);
    else if (match[2] !== undefined) tokens.push(Number(match[2]));
  }

  const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
  let current: unknown = root;
  for (const token of tokens) {
    if (current === null || current === undefined) return undefined;
    if (typeof token === 'number') {
      if (!Array.isArray(current)) return undefined;
      current = current[token];
    } else {
      if (FORBIDDEN_KEYS.has(token)) return undefined;
      if (typeof current !== 'object') return undefined;
      if (!Object.prototype.hasOwnProperty.call(current, token)) return undefined;
      current = (current as Record<string, unknown>)[token];
    }
  }
  return current;
}

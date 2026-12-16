import { describe, expect, it } from 'vitest';
import {
  buildUrlWithQueryParams,
  inferBodyMode,
  isValidJsonBody,
  parseCurlCommand,
  parseFormUrlEncoded,
  parseQueryParamsFromUrl,
  serializeFormUrlEncoded,
} from './api-editor-utils.js';

describe('api-editor-utils', () => {
  it('parses simple and full curl commands', () => {
    expect(parseCurlCommand('https://airportgap.com/api/airports')).toBeNull();

    const simple = parseCurlCommand('curl https://airportgap.com/api/airports');
    expect(simple).toEqual({
      url: 'https://airportgap.com/api/airports',
      method: undefined,
      headers: {},
      body: undefined,
      auth: undefined,
    });

    const full = parseCurlCommand(
      `curl -X POST "https://airportgap.com/api/airports/distance" \\\n` +
        `  -H "Content-Type: application/json" \\\n` +
        `  -H "Authorization: Bearer secret-tok" \\\n` +
        `  -d '{"from":"KIX","to":"NRT"}'`,
    );
    expect(full).toEqual({
      url: 'https://airportgap.com/api/airports/distance',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"from":"KIX","to":"NRT"}',
      auth: { type: 'bearer', token: 'secret-tok' },
    });
  });

  it('infers POST method and JSON header for curl --json', () => {
    const parsed = parseCurlCommand(`curl https://api.example.com/items --json '{"name":"demo"}'`);
    expect(parsed?.method).toBe('POST');
    expect(parsed?.headers['Content-Type']).toBe('application/json');
    expect(parsed?.body).toBe('{"name":"demo"}');
  });

  it('parses and rebuilds query params while preserving Skena variables', () => {
    const rows = parseQueryParamsFromUrl(
      'https://api.example.com/search?q=hello%20world&page=${page}',
    );
    expect(rows).toEqual([
      { key: 'q', value: 'hello world' },
      { key: 'page', value: '${page}' },
    ]);

    const rebuilt = buildUrlWithQueryParams('https://api.example.com/search?old=1#top', rows);
    expect(rebuilt).toBe('https://api.example.com/search?q=hello%20world&page=${page}#top');
  });

  it('parses and serializes form-urlencoded bodies', () => {
    const rows = parseFormUrlEncoded('from=KIX&to=NRT');
    expect(rows).toEqual([
      { key: 'from', value: 'KIX' },
      { key: 'to', value: 'NRT' },
    ]);
    expect(serializeFormUrlEncoded(rows)).toBe('from=KIX&to=NRT');
  });

  it('infers body mode and validates JSON body safely', () => {
    expect(isValidJsonBody('{"from":"KIX","to":"NRT"}')).toBe(true);
    expect(isValidJsonBody('from=KIX&to=NRT')).toBe(false);
    expect(
      inferBodyMode({
        id: 'req-1',
        name: 'req-1',
        protocol: 'rest',
        method: 'POST',
        url: 'https://airportgap.com/api/airports/distance',
        headers: {},
        auth: { type: 'none' },
        body: '{"from":"KIX","to":"NRT"}',
      }),
    ).toBe('json');
  });
});

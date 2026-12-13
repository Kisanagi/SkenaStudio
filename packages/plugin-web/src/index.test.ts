import { KeywordRegistry } from '@skena/core';
import { describe, expect, it } from 'vitest';
import { registerWebPlugin, webKeywords } from './index.js';

describe('@skena/plugin-web', () => {
  it('registers all 27 built-in web keywords without duplicates', () => {
    const registry = new KeywordRegistry();
    registerWebPlugin(registry);
    expect(registry.list().length).toBe(webKeywords.length);
    expect(registry.has('openBrowser')).toBe(true);
    expect(registry.has('click')).toBe(true);
    expect(registry.has('setText')).toBe(true);
    expect(registry.has('verifyText')).toBe(true);
    expect(registry.has('takeScreenshot')).toBe(true);
  });
});

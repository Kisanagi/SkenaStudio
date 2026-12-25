import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KeywordRegistry, type ExecutionContext } from '@skena/core';
import type { Page } from 'playwright-core';
import { describe, expect, it, vi } from 'vitest';
import { registerWebPlugin, webKeywords } from './index.js';
import { candidateToLocator } from './session.js';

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

  it('rejects uploadFile paths escaping outside projectDir', async () => {
    const registry = new KeywordRegistry();
    registerWebPlugin(registry);
    const uploadDef = registry.get('uploadFile');
    expect(uploadDef).toBeDefined();

    const projectDir = join(tmpdir(), 'skena-web-proj');
    const fakeCtx = {
      projectDir,
    } as unknown as ExecutionContext;

    await expect(
      uploadDef!.execute(fakeCtx, { selector: '#file', filePath: '../../outside.txt' }),
    ).rejects.toThrow(/escapes project directory/i);

    await expect(
      uploadDef!.execute(fakeCtx, {
        selector: '#file',
        filePath: join(tmpdir(), 'external-secret.key'),
      }),
    ).rejects.toThrow(/escapes project directory/i);
  });

  it('unescapes apostrophes and quotes in role selectors produced by Recorder or Smart Paste', () => {
    const getByRole = vi.fn().mockReturnValue({});
    const fakePage = { getByRole } as unknown as Page;

    candidateToLocator(fakePage, {
      type: 'role',
      value: "button[name='Don\\'t Save']",
      score: 0.95,
    });
    expect(getByRole).toHaveBeenCalledWith('button', { name: "Don't Save" });

    candidateToLocator(fakePage, {
      type: 'role',
      value: 'button[name="Mode \\"Gelap\\""]',
      score: 0.95,
    });
    expect(getByRole).toHaveBeenCalledWith('button', { name: 'Mode "Gelap"' });
  });
});

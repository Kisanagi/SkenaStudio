import type { TestCase, TestObject } from '@skena/schema';
import { describe, expect, it } from 'vitest';
import {
  pyLiteral,
  sanitizePythonIdentifier,
  suggestedPythonFilename,
  testCaseToPythonPlaywright,
} from './python-playwright-exporter.js';

const sampleObjects: Record<string, TestObject> = {
  inputUsername: {
    id: 'inputUsername',
    name: 'Username Input',
    frame: null,
    selectors: [{ type: 'css', value: '#username', score: 95 }],
  },
  btnLogin: {
    id: 'btnLogin',
    name: 'Sign In Button',
    frame: null,
    selectors: [{ type: 'role', value: "button[name='Sign In']", score: 98 }],
  },
  frameBanner: {
    id: 'frameBanner',
    name: 'Welcome Banner',
    frame: 'iframe#main',
    selectors: [{ type: 'text', value: 'Welcome back', score: 90 }],
  },
};

const sampleCase: TestCase = {
  id: 'login',
  name: 'Login Flow',
  description: 'Verify login',
  mode: 'manual',
  tags: [],
  steps: [
    {
      id: 'step-1',
      keyword: 'openBrowser',
      args: { url: 'https://example.com/login' },
      enabled: true,
      continueOnFailure: false,
    },
    {
      id: 'step-2',
      keyword: 'setText',
      args: { objectId: 'inputUsername', text: 'admin' },
      enabled: true,
      continueOnFailure: false,
    },
    {
      id: 'step-3',
      keyword: 'click',
      args: { objectId: 'btnLogin' },
      enabled: true,
      continueOnFailure: false,
    },
    {
      id: 'step-4',
      keyword: 'verifyElementVisible',
      args: { objectId: 'frameBanner' },
      enabled: true,
      continueOnFailure: false,
    },
    {
      id: 'step-5',
      keyword: 'click',
      args: { selector: '.disabled-btn' },
      enabled: false,
      continueOnFailure: false,
    },
  ],
};

describe('python-playwright-exporter', () => {
  it('generates pytest-playwright script with resolved object repository selectors', () => {
    const code = testCaseToPythonPlaywright(sampleCase, sampleObjects, { style: 'pytest' });
    expect(code).toContain('from playwright.sync_api import Page, expect');
    expect(code).toContain('def test_login_flow(page: Page) -> None:');
    expect(code).toContain('page.goto("https://example.com/login")');
    expect(code).toContain('page.locator("#username").fill("admin")');
    expect(code).toContain('page.get_by_role("button", name="Sign In").click()');
    expect(code).toContain(
      'expect(page.frame_locator("iframe#main").get_by_text("Welcome back")).to_be_visible()',
    );
    expect(code).toContain('# [disabled] click');
  });

  it('generates standalone sync_playwright script', () => {
    const code = testCaseToPythonPlaywright(sampleCase, sampleObjects, {
      style: 'standalone',
      headless: false,
    });
    expect(code).toContain('with sync_playwright() as p:');
    expect(code).toContain('browser = p.chromium.launch(headless=False)');
    expect(code).toContain('if __name__ == "__main__":');
  });

  it('generates safe python filenames and avoids Python reserved keywords', () => {
    expect(suggestedPythonFilename('Login Flow!')).toBe('test_login_flow.py');
    expect(suggestedPythonFilename('test_checkout')).toBe('test_checkout.py');
    expect(sanitizePythonIdentifier('from')).toBe('from_');
    expect(sanitizePythonIdentifier('class')).toBe('class_');
    expect(pyLiteral({ ok: true, empty: null, items: [false, 42] })).toBe(
      '{"ok": True, "empty": None, "items": [False, 42]}',
    );
  });

  it('picks highest-score selector and maps delay, takeScreenshot, and setVariable booleans', () => {
    const code = testCaseToPythonPlaywright(
      {
        id: 'util-case',
        name: 'Util Case',
        mode: 'manual',
        tags: [],
        steps: [
          {
            id: 's1',
            keyword: 'click',
            args: { objectId: 'rankedObj' },
            enabled: true,
            continueOnFailure: false,
          },
          {
            id: 's2',
            keyword: 'delay',
            args: { ms: 500 },
            enabled: true,
            continueOnFailure: false,
          },
          {
            id: 's3',
            keyword: 'takeScreenshot',
            args: { fileName: 'home.png', fullPage: true },
            enabled: true,
            continueOnFailure: false,
          },
          {
            id: 's4',
            keyword: 'setVariable',
            args: { name: 'from', value: true },
            enabled: true,
            continueOnFailure: false,
          },
        ],
      },
      {
        rankedObj: {
          id: 'rankedObj',
          name: 'Ranked Object',
          frame: null,
          selectors: [
            { type: 'xpath', value: '//button[1]', score: 40 },
            { type: 'testid', value: 'submit-btn', score: 99 },
          ],
        },
      },
    );
    expect(code).not.toContain('import re');
    expect(code).toContain('page.get_by_test_id("submit-btn").click()');
    expect(code).toContain('page.wait_for_timeout(500)');
    expect(code).toContain('page.screenshot(path="home.png", full_page=True)');
    expect(code).toContain('from_ = True');
  });
});

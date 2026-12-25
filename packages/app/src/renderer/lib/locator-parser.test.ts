import { describe, expect, it } from 'vitest';
import {
  mergeRepickedSelectors,
  parsePlaywrightLocator,
  validateSelectorString,
} from './locator-parser.js';

describe('parsePlaywrightLocator', () => {
  it('converts Python Playwright get_by_role with name', () => {
    expect(parsePlaywrightLocator('page.get_by_role("button", name="Mode Gelap")')).toEqual({
      type: 'role',
      value: 'button[name="Mode Gelap"]',
      selector: 'role=button[name="Mode Gelap"]',
    });
  });

  it('converts JS/TS Playwright getByRole with options object and chained action', () => {
    expect(
      parsePlaywrightLocator("await page.getByRole('button', { name: 'Mode Terang' }).click()"),
    ).toEqual({
      type: 'role',
      value: 'button[name="Mode Terang"]',
      selector: 'role=button[name="Mode Terang"]',
    });
  });

  it('converts get_by_text, get_by_test_id, get_by_label, get_by_placeholder', () => {
    expect(parsePlaywrightLocator('page.get_by_text("Masuk")')).toEqual({
      type: 'text',
      value: 'Masuk',
      selector: 'text=Masuk',
    });
    expect(parsePlaywrightLocator("page.getByTestId('theme-toggle')")).toEqual({
      type: 'testid',
      value: 'theme-toggle',
      selector: '[data-testid="theme-toggle"]',
    });
    expect(parsePlaywrightLocator('page.get_by_label("Email")')).toEqual({
      type: 'label',
      value: 'Email',
      selector: 'label=Email',
    });
    expect(parsePlaywrightLocator('page.get_by_placeholder("Cari...")')).toEqual({
      type: 'placeholder',
      value: 'Cari...',
      selector: '[placeholder="Cari..."]',
    });
  });

  it('converts page.locator for CSS and XPath', () => {
    expect(parsePlaywrightLocator('page.locator("#btn-dark")')).toEqual({
      type: 'css',
      value: '#btn-dark',
      selector: '#btn-dark',
    });
    expect(parsePlaywrightLocator('page.locator("//button[@id=\'dark\']")')).toEqual({
      type: 'xpath',
      value: "//button[@id='dark']",
      selector: "xpath=//button[@id='dark']",
    });
  });

  it('returns null for normal CSS or role selectors', () => {
    expect(parsePlaywrightLocator('role=button[name="Mode Gelap"]')).toBeNull();
    expect(parsePlaywrightLocator('#btn-dark')).toBeNull();
  });
});

describe('validateSelectorString', () => {
  it('flags raw Playwright code and accepts valid selectors', () => {
    expect(validateSelectorString('page.get_by_role("button")')).not.toBeNull();
    expect(validateSelectorString('role=button[name="Mode Gelap"]')).toBeNull();
    expect(validateSelectorString('')).toBeNull();
  });
});

describe('mergeRepickedSelectors', () => {
  it('puts incoming selectors first and demotes unique old selectors as fallbacks', () => {
    const merged = mergeRepickedSelectors(
      [
        { type: 'css', value: '#old-btn', score: 0.9 },
        { type: 'role', value: 'button[name="Mode Gelap"]', score: 0.8 },
      ],
      [{ type: 'role', value: 'button[name="Mode Gelap"]', score: 0.95 }],
    );
    expect(merged).toEqual([
      { type: 'role', value: 'button[name="Mode Gelap"]', score: 0.95 },
      { type: 'css', value: '#old-btn', score: 0.45 },
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import { generateSelectors, isLikelyDynamicId, suggestObjectId } from './selector-generator.js';

describe('@skena/recorder selector generator', () => {
  it('ranks testid > role > stable id > label > css > xpath', () => {
    const selectors = generateSelectors({
      tag: 'button',
      id: 'login-btn',
      testId: 'login-submit',
      ariaLabel: 'Sign in',
      cssPath: '#login-btn',
      xpath: '//*[@id="login-btn"]',
      frameSelector: null,
    });

    expect(selectors[0]).toEqual({ type: 'testid', value: 'login-submit', score: 0.98 });
    expect(selectors[1]).toEqual({
      type: 'role',
      value: "button[name='Sign in']",
      score: 0.95,
    });
    expect(selectors[2]).toEqual({ type: 'id', value: 'login-btn', score: 0.9 });
  });

  it('penalizes dynamic UUID/numeric IDs', () => {
    expect(isLikelyDynamicId('a1b2c3d4-e5f6-7890-abcd-ef1234567890')).toBe(true);
    expect(isLikelyDynamicId('field_9827345')).toBe(true);
    expect(isLikelyDynamicId('username')).toBe(false);

    const selectors = generateSelectors({
      tag: 'input',
      id: 'mui-12345',
      name: 'email',
      frameSelector: null,
    });
    const idCandidate = selectors.find((s) => s.type === 'id');
    const cssCandidate = selectors.find((s) => s.type === 'css');
    expect(idCandidate!.score).toBeLessThan(cssCandidate!.score);
  });

  it('suggests clean camelCase object IDs', () => {
    expect(
      suggestObjectId({
        tag: 'button',
        ariaLabel: 'Sign in now',
        frameSelector: null,
      }),
    ).toBe('btnSignInNow');
  });
});

import { describe, expect, it } from 'vitest';
import {
  coerceProfileVarValue,
  detectProfileVarKind,
  DraftApiRequestSchema,
  DraftProfileSchema,
  DraftTestObjectSchema,
} from './editor-drafts.js';

describe('editor draft schemas and profile variable typing', () => {
  it('keeps ObjectRepoEditor functional when adding an empty selector or clearing name/id', () => {
    const parsed = DraftTestObjectSchema.safeParse({
      id: '',
      name: '',
      selectors: [
        { type: 'css', value: '#submit', score: 0.9 },
        { type: 'css', value: '', score: 0.7 },
      ],
      frame: null,
    });
    expect(parsed.success).toBe(true);
  });

  it('keeps ProfileEditor and ApiRequestEditor functional while clearing required text fields', () => {
    expect(DraftProfileSchema.safeParse({ name: '', variables: {} }).success).toBe(true);
    expect(DraftApiRequestSchema.safeParse({ id: 'req1', name: '', url: '' }).success).toBe(true);
  });

  it('preserves boolean and number types when editing profile variables', () => {
    expect(detectProfileVarKind(false)).toBe('boolean');
    expect(detectProfileVarKind(3)).toBe('number');
    expect(detectProfileVarKind('http://localhost')).toBe('string');

    expect(coerceProfileVarValue('false', 'boolean')).toBe(false);
    expect(coerceProfileVarValue('true', 'boolean')).toBe(true);
    expect(coerceProfileVarValue('42', 'number')).toBe(42);
    expect(coerceProfileVarValue('false', 'string')).toBe('false');
  });
});

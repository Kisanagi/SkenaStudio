import { describe, expect, it } from 'vitest';
import {
  collectSecretValues,
  isSensitiveKey,
  maskSecretsInEvent,
  maskSecretsInString,
  maskSecretVariables,
} from './secrets-masker.js';

describe('secrets-masker', () => {
  it('detects sensitive variable names and masks values in logs, vars, and events', () => {
    expect(isSensitiveKey('password')).toBe(true);
    expect(isSensitiveKey('authToken')).toBe(true);
    expect(isSensitiveKey('api_key')).toBe(true);
    expect(isSensitiveKey('baseUrl')).toBe(false);

    const secrets = collectSecretValues([
      { baseUrl: 'http://localhost', apiKey: 'sk-super-secret-999', password: 'myPassword123' },
    ]);
    expect(secrets.has('sk-super-secret-999')).toBe(true);
    expect(secrets.has('myPassword123')).toBe(true);
    expect(secrets.has('http://localhost')).toBe(false);

    const maskedText = maskSecretsInString(
      'Auth failed for sk-super-secret-999 using myPassword123',
      secrets,
    );
    expect(maskedText).toBe('Auth failed for *** using ***');

    const maskedVars = maskSecretVariables(
      { baseUrl: 'http://localhost', apiKey: 'sk-super-secret-999', note: 'using myPassword123' },
      secrets,
    );
    expect(maskedVars.apiKey).toBe('***');
    expect(maskedVars.note).toBe('using ***');
    expect(maskedVars.baseUrl).toBe('http://localhost');

    const ev = maskSecretsInEvent(
      {
        type: 'log',
        timestamp: '2026-01-01T00:00:00Z',
        level: 'info',
        message: 'Token=sk-super-secret-999',
      },
      secrets,
    );
    expect(ev.type === 'log' && ev.message).toBe('Token=***');
  });
});

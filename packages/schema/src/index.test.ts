import { describe, expect, it } from 'vitest';
import {
  ProfileSchema,
  ProjectConfigSchema,
  TestCaseSchema,
  TestObjectSchema,
  TestSuiteSchema,
} from './index.js';

describe('@skena/schema', () => {
  it('validates ProjectConfig with defaults', () => {
    const parsed = ProjectConfigSchema.parse({ name: 'Demo Project' });
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.defaultBrowser).toBe('chromium');
    expect(parsed.defaultProfile).toBe('default');
    expect(parsed.timeoutMs).toBe(30000);
  });

  it('validates TestObject with multiple selectors', () => {
    const parsed = TestObjectSchema.parse({
      id: 'btnLogin',
      name: 'Login Button',
      selectors: [
        { type: 'role', value: "button[name='Login']", score: 0.95 },
        { type: 'css', value: '#login-btn', score: 0.8 },
      ],
    });
    expect(parsed.selectors).toHaveLength(2);
    expect(parsed.frame).toBeNull();
  });

  it('rejects TestObject without selectors', () => {
    const result = TestObjectSchema.safeParse({
      id: 'empty',
      name: 'Empty',
      selectors: [],
    });
    expect(result.success).toBe(false);
  });

  it('validates TestCase, TestSuite, and Profile', () => {
    const tc = TestCaseSchema.parse({
      id: 'tc-login',
      name: 'Login Success',
      steps: [{ id: 's1', keyword: 'openBrowser', args: { url: '${baseUrl}' } }],
    });
    expect(tc.mode).toBe('manual');
    expect(tc.steps[0]?.enabled).toBe(true);

    const suite = TestSuiteSchema.parse({
      id: 'suite-smoke',
      name: 'Smoke Suite',
      testCases: ['Test Cases/login.tc.json'],
    });
    expect(suite.stopOnFailure).toBe(false);

    const profile = ProfileSchema.parse({
      name: 'default',
      variables: { baseUrl: 'http://127.0.0.1:4173', retries: 1, headless: true },
    });
    expect(profile.variables.baseUrl).toBe('http://127.0.0.1:4173');
  });
});

import { describe, expect, it } from 'vitest';
import {
  AppInfoResponseSchema,
  AppSettingsSchema,
  CreateProjectRequestSchema,
  DebugCommandSchema,
  KeywordMetaSchema,
  StartRunRequestSchema,
  ValidationIssueSchema,
} from './ipc.js';

describe('@skena/app IPC schemas', () => {
  it('validates app info response', () => {
    const parsed = AppInfoResponseSchema.parse({
      name: 'Skena',
      version: '0.0.1',
      electron: '34.0.0',
      node: '22.0.0',
      platform: 'win32',
    });
    expect(parsed.name).toBe('Skena');
  });

  it('validates app settings defaults and project creation', () => {
    const settings = AppSettingsSchema.parse({});
    expect(settings.theme).toBe('dark');
    expect(settings.language).toBe('id');
    expect(settings.recentProjects).toEqual([]);
    expect(settings.trustedProjects).toEqual([]);

    expect(CreateProjectRequestSchema.safeParse({ projectDir: '', name: 'Demo' }).success).toBe(
      false,
    );
    expect(
      StartRunRequestSchema.parse({
        projectDir: 'examples/demo-project',
        suiteRef: 'Test Suites/smoke.suite.json',
        browser: 'chromium',
        profile: 'default',
      }).headed,
    ).toBe(false);

    expect(
      KeywordMetaSchema.parse({
        name: 'click',
        category: 'action',
        description: 'Click element',
        argNames: ['objectId', 'selector'],
      }).argNames,
    ).toContain('objectId');

    const debugRun = StartRunRequestSchema.parse({
      projectDir: 'examples/demo-project',
      suiteRef: 'Test Cases/login.tc.json',
      targetType: 'case',
      browser: 'chromium',
      profile: 'default',
      debug: true,
      breakpoints: ['step-2'],
      fromStepId: 'step-1',
    });
    expect(debugRun.targetType).toBe('case');
    expect(debugRun.debug).toBe(true);
    expect(DebugCommandSchema.parse({ type: 'stepOver' }).type).toBe('stepOver');
    expect(
      ValidationIssueSchema.parse({
        severity: 'error',
        file: 'Test Cases/login.tc.json',
        stepId: 'step-2',
        message: 'Missing objectId',
      }).severity,
    ).toBe('error');
  });
});

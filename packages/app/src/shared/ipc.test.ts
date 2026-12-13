import { describe, expect, it } from 'vitest';
import {
  AppInfoResponseSchema,
  AppSettingsSchema,
  CreateProjectRequestSchema,
  KeywordMetaSchema,
  StartRunRequestSchema,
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
  });
});

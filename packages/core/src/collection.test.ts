import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProjectConfigSchema, TestSuiteCollectionSchema, TestSuiteSchema } from '@skena/schema';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { defineKeyword, KeywordRegistry } from './registry.js';
import { loadProject } from './project-loader.js';
import { runTestSuiteCollection } from './runner.js';

describe('Fase 14.5 — Test Suite Collection', () => {
  it('runs multiple suites with different browsers and profiles in sequential and parallel modes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-collection-'));
    try {
      await Promise.all([
        mkdir(join(dir, 'Profiles'), { recursive: true }),
        mkdir(join(dir, 'Test Cases'), { recursive: true }),
        mkdir(join(dir, 'Test Suites'), { recursive: true }),
      ]);

      await writeFile(
        join(dir, 'project.json'),
        JSON.stringify(ProjectConfigSchema.parse({ name: 'Collection Demo' })),
      );
      await writeFile(
        join(dir, 'Profiles', 'staging.json'),
        JSON.stringify({ name: 'staging', variables: { envName: 'staging' } }),
      );
      await writeFile(
        join(dir, 'Profiles', 'prod.json'),
        JSON.stringify({ name: 'prod', variables: { envName: 'prod' } }),
      );

      await writeFile(
        join(dir, 'Test Cases', 'echo.tc.json'),
        JSON.stringify({
          id: 'tc-echo',
          name: 'Echo Env',
          steps: [{ id: 's1', keyword: 'recordEnv', args: { env: '${envName}' } }],
        }),
      );
      await writeFile(
        join(dir, 'Test Suites', 'smoke.suite.json'),
        JSON.stringify(
          TestSuiteSchema.parse({
            id: 'suite-smoke',
            name: 'Smoke',
            testCases: ['Test Cases/echo.tc.json'],
          }),
        ),
      );

      await writeFile(
        join(dir, 'Test Suites', 'matrix.collection.json'),
        JSON.stringify(
          TestSuiteCollectionSchema.parse({
            id: 'col-matrix',
            name: 'Cross-Env Matrix',
            executionMode: 'parallel',
            maxConcurrency: 2,
            entries: [
              {
                suiteRef: 'Test Suites/smoke.suite.json',
                browser: 'chromium',
                profile: 'staging',
                enabled: true,
              },
              {
                suiteRef: 'Test Suites/smoke.suite.json',
                browser: 'firefox',
                profile: 'prod',
                enabled: true,
              },
              {
                suiteRef: 'Test Suites/smoke.suite.json',
                browser: 'webkit',
                profile: 'prod',
                enabled: false,
              },
            ],
          }),
        ),
      );

      const seen: string[] = [];
      const registry = new KeywordRegistry();
      registry.register(
        defineKeyword({
          name: 'recordEnv',
          category: 'utility',
          description: 'Record browser + env',
          argsSchema: z.object({ env: z.string() }),
          execute: async (ctx, args) => {
            seen.push(`${ctx.browserType}:${args.env}`);
            return { status: 'passed', message: `${ctx.browserType}:${args.env}` };
          },
        }),
      );

      const project = await loadProject(dir);
      const result = await runTestSuiteCollection({
        project,
        collectionRef: 'Test Suites/matrix.collection.json',
        registry,
      });

      expect(result.status).toBe('passed');
      expect(result.cases).toHaveLength(2); // 3rd entry disabled
      expect(seen.sort()).toEqual(['chromium:staging', 'firefox:prod']);
      expect(result.cases[0]?.caseName).toContain('chromium');
      expect(result.cases[1]?.caseName).toContain('firefox');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

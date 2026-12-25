import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  defineKeyword,
  evaluateCondition,
  evaluateExpression,
  initProject,
  KeywordRegistry,
  loadProject,
  loadTestData,
  runSingleTestCase,
  runTestSuiteCollection,
  safeResolve,
  stepsToTypeScript,
  typeScriptToSteps,
  validateProjectStatic,
} from './index.js';
import { z } from 'zod';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('core audit fixes', () => {
  it('blocks path traversal in safeResolve and loadTestData while allowing internal paths', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-path-'));
    tempDirs.push(dir);

    expect(safeResolve(dir, 'Test Data/users.csv')).toBe(join(dir, 'Test Data', 'users.csv'));
    expect(() => safeResolve(dir, '../outside.csv')).toThrow(/escapes project directory/i);
    await expect(loadTestData(dir, '../outside.csv')).rejects.toThrow(/escapes project directory/i);
  });

  it('loads healthy project files when one JSON file is broken and surfaces loadErrors in validation', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-broken-json-'));
    tempDirs.push(dir);
    await initProject(dir, 'Resilient Project');

    await writeFile(
      join(dir, 'Object Repository', 'good.obj.json'),
      JSON.stringify({
        id: 'btnGood',
        name: 'Good',
        selectors: [{ type: 'css', value: '#good', score: 0.9 }],
      }),
      'utf-8',
    );
    await writeFile(join(dir, 'Object Repository', 'broken.obj.json'), '{ invalid json', 'utf-8');

    const loaded = await loadProject(dir);
    expect(loaded.objects.has('btnGood')).toBe(true);
    expect(loaded.loadErrors).toHaveLength(1);
    expect(loaded.loadErrors?.[0]?.file).toBe('Object Repository/broken.obj.json');

    const issues = validateProjectStatic(loaded);
    expect(
      issues.some((i) => i.severity === 'error' && i.file === 'Object Repository/broken.obj.json'),
    ).toBe(true);
  });

  it('evaluates ${var} inside quoted strings without breaking quotes or leaking prototype keys', () => {
    const vars = { username: 'de"mo', banner: 'Welcome, de"mo!' };
    expect(evaluateCondition('"Welcome, ${username}!" == banner', vars)).toBe(true);
    expect(evaluateExpression('"Hi ${role}"', {}, { role: 'Admin' })).toBe('Hi Admin');
    expect(evaluateExpression('toString', {})).toBeUndefined();
  });

  it('converts Manual DSL conditions to runnable Script Mode TypeScript and round-trips losslessly', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-dsl-script-'));
    tempDirs.push(dir);
    await initProject(dir, 'Script DSL');

    const manualCase = {
      id: 'tc-dsl',
      name: 'DSL Roundtrip',
      tags: [],
      mode: 'manual' as const,
      steps: [
        {
          id: 'step-1',
          keyword: 'setVariable',
          args: { name: 'banner', value: 'Welcome Promo' },
          enabled: true,
          continueOnFailure: false,
        },
        {
          id: 'if-1',
          keyword: 'if',
          args: { condition: 'banner contains "Promo" && ${minCount} > 0' },
          enabled: true,
          continueOnFailure: false,
          steps: [
            {
              id: 'step-2',
              keyword: 'setVariable',
              args: { name: 'matched', value: 'yes' },
              enabled: true,
              continueOnFailure: false,
            },
          ],
        },
      ],
    };

    const tsCode = stepsToTypeScript(manualCase);
    expect(tsCode).toContain('cond("banner contains \\"Promo\\" && ${minCount} > 0")');

    const parsedBack = typeScriptToSteps(tsCode);
    expect(parsedBack.ok).toBe(true);
    if (parsedBack.ok) {
      expect(parsedBack.steps[1]?.args.condition).toBe(
        'banner contains "Promo" && ${minCount} > 0',
      );
    }

    await writeFile(
      join(dir, 'Test Cases', 'dsl.tc.json'),
      JSON.stringify({ ...manualCase, mode: 'script', script: tsCode }),
      'utf-8',
    );
    const project = await loadProject(dir);
    const res = await runSingleTestCase({
      project,
      caseRef: 'Test Cases/dsl.tc.json',
      registry: new KeywordRegistry(),
      variableOverrides: { minCount: 2 },
    });
    expect(res.status).toBe('passed');
  });

  it('isolates parallel Test Suite Collection entry report directories so screenshots do not collide', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-col-iso-'));
    tempDirs.push(dir);
    await initProject(dir, 'Parallel Isolation');

    await writeFile(
      join(dir, 'Test Cases', 'fail.tc.json'),
      JSON.stringify({
        id: 'tc-fail',
        name: 'Fail Case',
        mode: 'manual',
        steps: [{ id: 's1', keyword: 'boom', args: {}, enabled: true, continueOnFailure: false }],
      }),
      'utf-8',
    );
    await writeFile(
      join(dir, 'Test Suites', 's.suite.json'),
      JSON.stringify({
        id: 'suite-s',
        name: 'Suite S',
        testCases: ['Test Cases/fail.tc.json'],
      }),
      'utf-8',
    );
    await writeFile(
      join(dir, 'Test Suites', 'c.collection.json'),
      JSON.stringify({
        id: 'col-c',
        name: 'Parallel Browsers',
        executionMode: 'parallel',
        maxConcurrency: 2,
        entries: [
          { suiteRef: 'Test Suites/s.suite.json', browser: 'chromium', profile: 'default' },
          { suiteRef: 'Test Suites/s.suite.json', browser: 'firefox', profile: 'default' },
        ],
      }),
      'utf-8',
    );

    const registry = new KeywordRegistry();
    registry.register(
      defineKeyword({
        name: 'boom',
        category: 'action',
        description: 'Fails and writes fake screenshot',
        argsSchema: z.object({}),
        execute: async (ctx) => {
          ctx.captureScreenshot = async (filePath) => {
            await writeFile(filePath, ctx.browserType, 'utf-8');
            return true;
          };
          return { status: 'failed', message: 'boom' };
        },
      }),
    );

    const project = await loadProject(dir);
    const reportDir = join(dir, 'Reports', 'run-1');
    const colRes = await runTestSuiteCollection({
      project,
      collectionRef: 'Test Suites/c.collection.json',
      registry,
      reportDir,
    });

    expect(colRes.status).toBe('failed');
    const shotPaths = colRes.cases
      .map((c) => c.steps[0]?.screenshotPath)
      .filter(Boolean) as string[];
    expect(shotPaths).toHaveLength(2);
    expect(new Set(shotPaths).size).toBe(2);
    for (const p of shotPaths) {
      expect(existsSync(p)).toBe(true);
    }
  });
});

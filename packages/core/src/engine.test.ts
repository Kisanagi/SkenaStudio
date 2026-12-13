import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  EventBus,
  KeywordRegistry,
  loadProject,
  resolveTestObject,
  resolveVariables,
  runTestSuite,
} from './index.js';

describe('@skena/core engine', () => {
  it('resolves ${var} and ${GlobalVariable.var} recursively', () => {
    const vars = { baseUrl: 'http://localhost:4173', user: 'alice', count: 3 };
    expect(resolveVariables('${baseUrl}/login', vars)).toBe('http://localhost:4173/login');
    expect(resolveVariables('${GlobalVariable.user}', vars)).toBe('alice');
    expect(resolveVariables('${count}', vars)).toBe(3);
    expect(resolveVariables({ url: '${baseUrl}', list: ['${user}'] }, vars)).toEqual({
      url: 'http://localhost:4173',
      list: ['alice'],
    });
  });

  it('sorts test object selectors by descending score', () => {
    const objects = new Map([
      [
        'btn',
        {
          id: 'btn',
          name: 'Button',
          frame: null,
          selectors: [
            { type: 'css' as const, value: '.btn', score: 0.5 },
            { type: 'testid' as const, value: 'submit', score: 0.95 },
          ],
        },
      ],
    ]);
    const resolved = resolveTestObject(objects, 'btn');
    expect(resolved.selectors[0]?.type).toBe('testid');
  });

  it('loads examples/demo-project cleanly', async () => {
    const demoDir = resolve(import.meta.dirname, '../../../examples/demo-project');
    const project = await loadProject(demoDir);
    expect(project.config.name).toBe('Demo Project');
    expect(project.profiles.has('default')).toBe(true);
    expect(project.objects.has('btnLogin')).toBe(true);
    expect(project.testCases.has('Test Cases/login.tc.json')).toBe(true);
    expect(project.testSuites.has('Test Suites/smoke.suite.json')).toBe(true);
  });

  it('executes a suite, emits NDJSON events, and captures screenshot on failure', async () => {
    const demoDir = resolve(import.meta.dirname, '../../../examples/demo-project');
    const project = await loadProject(demoDir);
    const reportDir = await mkdtemp(join(tmpdir(), 'skena-core-test-'));

    try {
      const registry = new KeywordRegistry();
      registry.register({
        name: 'openBrowser',
        category: 'navigation',
        description: 'mock open',
        argsSchema: z.object({ url: z.string() }),
        execute: async (ctx) => {
          ctx.captureScreenshot = async (filePath) => {
            await writeFile(filePath, 'fake-png');
            return true;
          };
          return { status: 'passed', message: 'opened' };
        },
      });
      registry.register({
        name: 'setText',
        category: 'action',
        description: 'mock setText',
        argsSchema: z.object({ objectId: z.string(), text: z.string() }),
        execute: async () => ({ status: 'failed', message: 'element missing' }),
      });

      const bus = new EventBus();
      const lines: string[] = [];
      bus.pipeNdjson((line) => lines.push(line));

      const result = await runTestSuite({
        project,
        suiteRef: 'Test Suites/smoke.suite.json',
        registry,
        eventBus: bus,
        reportDir,
      });

      expect(result.status).toBe('failed');
      expect(result.cases[0]?.steps[0]?.status).toBe('passed');
      expect(result.cases[0]?.steps[1]?.status).toBe('failed');
      expect(result.cases[0]?.steps[1]?.screenshotPath).toContain('screenshots');
      expect(lines.length).toBeGreaterThanOrEqual(4);
    } finally {
      await rm(reportDir, { recursive: true, force: true });
    }
  });
});

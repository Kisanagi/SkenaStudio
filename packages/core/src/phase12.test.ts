import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TestCaseSchema, TestSuiteSchema } from '@skena/schema';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { discoverCustomKeywordMetadata } from './custom-keywords.js';
import { evaluateCondition } from './expression.js';
import { KeywordRegistry } from './registry.js';
import { runSingleTestCase, runTestSuite } from './runner.js';
import { stepsToTypeScript, typeScriptToSteps } from './script-codec.js';
import type { LoadedProject } from './types.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

async function createBaseProject(): Promise<{
  project: LoadedProject;
  registry: KeywordRegistry;
  trace: string[];
}> {
  const rootDir = await mkdtemp(join(tmpdir(), 'skena-phase12-'));
  tempDirs.push(rootDir);

  const trace: string[] = [];
  const registry = new KeywordRegistry();
  registry.register({
    name: 'pushTrace',
    category: 'utility',
    description: 'Push text to trace array',
    argsSchema: z.object({ text: z.union([z.string(), z.number(), z.boolean()]) }),
    execute: async (_ctx, args) => {
      trace.push(String(args.text));
      return { status: 'passed', message: String(args.text) };
    },
  });
  registry.register({
    name: 'failStep',
    category: 'utility',
    description: 'Always fails with message',
    argsSchema: z.object({ message: z.string().default('boom') }),
    execute: async (_ctx, args) => {
      throw new Error(args.message);
    },
  });

  const project: LoadedProject = {
    rootDir,
    config: {
      schemaVersion: 1,
      name: 'Phase 12 Test',
      defaultBrowser: 'chromium',
      defaultProfile: 'default',
      timeoutMs: 10000,
      retryCount: 0,
    },
    profiles: new Map([['default', { name: 'default', variables: { env: 'staging', limit: 3 } }]]),
    objects: new Map(),
    apiRequests: new Map(),
    checkpoints: new Map(),
    testCases: new Map(),
    testSuites: new Map(),
  };

  return { project, registry, trace };
}

describe('Phase 12 — Control Flow, callTestCase, Custom Keywords, Listeners & Bi-directional TS', () => {
  it('12.1 executes if/else, for (range & items), while, and try/catch/finally', async () => {
    expect(evaluateCondition('env == "staging" && limit >= 3', { env: 'staging', limit: 3 })).toBe(
      true,
    );
    expect(evaluateCondition('msg contains "ok"', { msg: 'all ok now' })).toBe(true);

    const { project, registry, trace } = await createBaseProject();
    const tc = TestCaseSchema.parse({
      id: 'tc-cf',
      name: 'Control Flow',
      steps: [
        { id: 's1', keyword: 'setVariable', args: { name: 'role', value: 'admin' } },
        {
          id: 's2',
          keyword: 'if',
          args: { condition: 'role == "admin"' },
          steps: [{ id: 's2-then', keyword: 'pushTrace', args: { text: 'is-admin' } }],
          elseSteps: [{ id: 's2-else', keyword: 'pushTrace', args: { text: 'not-admin' } }],
        },
        {
          id: 's3',
          keyword: 'if',
          args: { condition: 'role == "guest"' },
          steps: [{ id: 's3-then', keyword: 'pushTrace', args: { text: 'is-guest' } }],
          elseSteps: [{ id: 's3-else', keyword: 'pushTrace', args: { text: 'not-guest' } }],
        },
        {
          id: 's4',
          keyword: 'for',
          args: { variable: 'idx', start: 1, end: 4 },
          steps: [{ id: 's4-body', keyword: 'pushTrace', args: { text: 'range:${idx}' } }],
        },
        {
          id: 's5',
          keyword: 'for',
          args: { variable: 'fruit', items: ['apple', 'banana'] },
          steps: [{ id: 's5-body', keyword: 'pushTrace', args: { text: 'item:${fruit}' } }],
        },
        { id: 's6', keyword: 'setVariable', args: { name: 'count', value: 0 } },
        {
          id: 's7',
          keyword: 'while',
          args: { condition: 'count < 2' },
          steps: [
            { id: 's7-a', keyword: 'pushTrace', args: { text: 'while:${count}' } },
            { id: 's7-b', keyword: 'setVariable', args: { name: 'count', value: '=count + 1' } },
          ],
        },
        {
          id: 's8',
          keyword: 'try',
          args: { errorVar: 'caughtErr' },
          steps: [{ id: 's8-try', keyword: 'failStep', args: { message: 'expected-boom' } }],
          catchSteps: [
            { id: 's8-catch', keyword: 'pushTrace', args: { text: 'caught:${caughtErr}' } },
          ],
          finallySteps: [{ id: 's8-fin', keyword: 'pushTrace', args: { text: 'finally-ran' } }],
        },
      ],
    });

    project.testCases.set('Test Cases/cf.tc.json', tc);
    const res = await runSingleTestCase({ project, caseRef: 'Test Cases/cf.tc.json', registry });
    expect(res.status).toBe('passed');
    expect(trace).toEqual([
      'is-admin',
      'not-guest',
      'range:1',
      'range:2',
      'range:3',
      'item:apple',
      'item:banana',
      'while:0',
      'while:1',
      'caught:expected-boom',
      'finally-ran',
    ]);
  });

  it('12.2 supports modular callTestCase with input params, output mapping, and circular detection', async () => {
    const { project, registry, trace } = await createBaseProject();

    const child = TestCaseSchema.parse({
      id: 'tc-child',
      name: 'Child Greeting',
      steps: [
        { id: 'c1', keyword: 'setVariable', args: { name: 'greeting', value: 'Hi ${user}!' } },
        { id: 'c2', keyword: 'pushTrace', args: { text: 'child:${greeting}' } },
      ],
    });

    const parent = TestCaseSchema.parse({
      id: 'tc-parent',
      name: 'Parent Flow',
      steps: [
        {
          id: 'p1',
          keyword: 'callTestCase',
          args: {
            testCase: 'Test Cases/child.tc.json',
            params: { user: 'Skena' },
            outputs: { greeting: 'parentMsg' },
          },
        },
        { id: 'p2', keyword: 'pushTrace', args: { text: 'parent:${parentMsg}' } },
      ],
    });

    const recursive = TestCaseSchema.parse({
      id: 'tc-loop',
      name: 'Self Loop',
      steps: [{ id: 'r1', keyword: 'callTestCase', args: { testCase: 'Test Cases/loop.tc.json' } }],
    });

    project.testCases.set('Test Cases/child.tc.json', child);
    project.testCases.set('Test Cases/parent.tc.json', parent);
    project.testCases.set('Test Cases/loop.tc.json', recursive);

    const res = await runSingleTestCase({
      project,
      caseRef: 'Test Cases/parent.tc.json',
      registry,
    });
    expect(res.status).toBe('passed');
    expect(trace).toEqual(['child:Hi Skena!', 'parent:Hi Skena!']);

    const loopRes = await runSingleTestCase({
      project,
      caseRef: 'Test Cases/loop.tc.json',
      registry,
    });
    expect(loopRes.status).toBe('failed');
    expect(loopRes.cases[0]?.steps[0]?.error).toMatch(/Circular callTestCase/i);
  });

  it('12.3 & 12.4 auto-loads TypeScript Custom Keywords and Test Listeners', async () => {
    const { project, registry, trace } = await createBaseProject();

    await mkdir(join(project.rootDir, 'Keywords'), { recursive: true });
    await writeFile(
      join(project.rootDir, 'Keywords', 'format.ts'),
      `export const keywords = [
        {
          name: 'custom.upper',
          description: 'Uppercase input text',
          argNames: ['text', 'saveAs'],
          async execute(ctx: { variables: Record<string, unknown> }, args: Record<string, unknown>) {
            const out: string = String(args.text ?? '').toUpperCase();
            if (args.saveAs) ctx.variables[String(args.saveAs)] = out;
            return { status: 'passed' as const, message: out };
          },
        },
      ];
      export async function echo(ctx: { variables: Record<string, unknown> }, args: Record<string, unknown>) {
        ctx.variables.echoed = 'echo:' + String(args.val ?? '');
        return { status: 'passed' as const };
      }
      `,
      'utf-8',
    );

    await mkdir(join(project.rootDir, 'Listeners'), { recursive: true });
    await writeFile(
      join(project.rootDir, 'Listeners', 'lifecycle.ts'),
      `const events: string[] = [];
      export default {
        name: 'LifecycleAudit',
        async beforeSuite(ctx: { variables: Record<string, unknown> }) {
          ctx.variables.fromSuiteHook = 'suite-ready';
          events.push('beforeSuite');
        },
        async beforeTestCase(ctx: { variables: Record<string, unknown> }) {
          ctx.variables.fromCaseHook = 'case-ready';
          events.push('beforeTestCase');
        },
        async afterTestCase(ctx: { variables: Record<string, unknown> }) {
          events.push('afterTestCase');
          ctx.variables.hookOrder = events.join(',');
        },
        async afterSuite(ctx: { variables: Record<string, unknown> }) {
          events.push('afterSuite');
          ctx.variables.finalHooks = events.join(',');
        },
      };
      `,
      'utf-8',
    );

    const discovered = await discoverCustomKeywordMetadata(project.rootDir);
    expect(discovered.map((d) => d.name)).toEqual(
      expect.arrayContaining(['custom.upper', 'custom.format.echo']),
    );

    const tc = TestCaseSchema.parse({
      id: 'tc-ext',
      name: 'Extensions Case',
      steps: [
        {
          id: 'e1',
          keyword: 'custom.upper',
          args: { text: '${fromSuiteHook}', saveAs: 'upperVal' },
        },
        { id: 'e2', keyword: 'custom.format.echo', args: { val: '${fromCaseHook}' } },
        { id: 'e3', keyword: 'pushTrace', args: { text: '${upperVal}|${echoed}' } },
      ],
    });
    const suite = TestSuiteSchema.parse({
      id: 'suite-ext',
      name: 'Ext Suite',
      testCases: ['Test Cases/ext.tc.json'],
    });
    project.testCases.set('Test Cases/ext.tc.json', tc);
    project.testSuites.set('Test Suites/ext.suite.json', suite);

    const suiteRes = await runTestSuite({
      project,
      suiteRef: 'Test Suites/ext.suite.json',
      registry,
    });
    expect(suiteRes.status).toBe('passed');
    expect(trace).toEqual(['SUITE-READY|echo:case-ready']);
  });

  it('12.5 round-trips Manual <-> TypeScript Script Mode and executes real TS scripts directly', async () => {
    const { project, registry, trace } = await createBaseProject();

    const originalCase = TestCaseSchema.parse({
      id: 'tc-bi',
      name: 'Bi-directional Case',
      steps: [
        { id: 's1', keyword: 'setVariable', args: { name: 'flag', value: true } },
        {
          id: 's2',
          keyword: 'if',
          args: { condition: 'vars.flag === true' },
          steps: [
            { id: 's3', keyword: 'pushTrace', args: { text: 'from-then' }, description: 'Log' },
          ],
          elseSteps: [{ id: 's4', keyword: 'pushTrace', args: { text: 'from-else' } }],
        },
        {
          id: 's5',
          keyword: 'for',
          args: { variable: 'k', start: 0, end: 2, step: 1 },
          steps: [{ id: 's6', keyword: 'pushTrace', args: { text: 'k=${k}' } }],
        },
      ],
    });

    const tsCode = stepsToTypeScript(originalCase);
    expect(tsCode).toContain('export default async function run');
    expect(tsCode).toContain('if (vars.flag === true)');
    expect(tsCode).toContain('for (let k = 0; k < 2; k += 1)');

    const roundTripped = typeScriptToSteps(tsCode);
    expect(roundTripped.ok).toBe(true);
    if (roundTripped.ok) {
      expect(roundTripped.steps.length).toBe(3);
      expect(roundTripped.steps[0]?.keyword).toBe('setVariable');
      expect(roundTripped.steps[1]?.keyword).toBe('if');
      expect(roundTripped.steps[1]?.steps?.[0]?.keyword).toBe('pushTrace');
      expect(roundTripped.steps[1]?.elseSteps?.[0]?.keyword).toBe('pushTrace');
      expect(roundTripped.steps[2]?.keyword).toBe('for');
    }

    // Direct execution of custom TypeScript script with types & native JS logic
    const scriptCase = TestCaseSchema.parse({
      id: 'tc-ts-exec',
      name: 'Direct TS Execution',
      mode: 'script',
      script: `
        import type { SkenaScriptApi } from '@skena/core';
        export default async function run({ step, vars, GlobalVariable }: SkenaScriptApi) {
          const items: string[] = ['alpha', 'beta'];
          for (const item of items) {
            vars.current = item;
            await step('pushTrace', { text: \`\${GlobalVariable.env}:\${item}\` }, { id: 'ts-' + item });
          }
        }
      `,
    });

    project.testCases.set('Test Cases/ts-exec.tc.json', scriptCase);
    const execRes = await runSingleTestCase({
      project,
      caseRef: 'Test Cases/ts-exec.tc.json',
      registry,
    });
    expect(execRes.status).toBe('passed');
    expect(trace).toEqual(['staging:alpha', 'staging:beta']);
    expect(execRes.cases[0]?.steps.map((s) => s.stepId)).toEqual(['ts-alpha', 'ts-beta']);
  });
});

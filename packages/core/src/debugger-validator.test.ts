import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TestCaseSchema } from '@skena/schema';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DebugController } from './debugger.js';
import { EventBus } from './event-bus.js';
import type { EngineEvent } from './events.js';
import { KeywordRegistry } from './registry.js';
import { runSingleTestCase } from './runner.js';
import type { LoadedProject } from './types.js';
import { validateTestCaseStatic } from './validator.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

async function makeMockProject(): Promise<{
  project: LoadedProject;
  executed: string[];
  registry: KeywordRegistry;
}> {
  const rootDir = await mkdtemp(join(tmpdir(), 'skena-phase11-'));
  tempDirs.push(rootDir);

  const executed: string[] = [];
  const registry = new KeywordRegistry();
  registry.register({
    name: 'recordStep',
    category: 'utility',
    description: 'Record step execution and optionally set a variable',
    argsSchema: z.object({
      label: z.string(),
      setVar: z.string().optional(),
      setVal: z.string().optional(),
    }),
    execute: async (ctx, args) => {
      executed.push(args.label);
      if (args.setVar) {
        ctx.variables[args.setVar] = args.setVal ?? '';
      }
      return { status: 'passed', message: `ran ${args.label}` };
    },
  });

  const tc = TestCaseSchema.parse({
    id: 'tc-flow',
    name: 'Flow Case',
    steps: [
      {
        id: 'step-1',
        keyword: 'recordStep',
        args: { label: 'one', setVar: 'token', setVal: 'abc' },
      },
      {
        id: 'step-2',
        keyword: 'recordStep',
        args: { label: 'two', setVar: 'stage', setVal: 'mid' },
      },
      { id: 'step-3', keyword: 'recordStep', args: { label: 'three' } },
      { id: 'step-4', keyword: 'recordStep', args: { label: 'four' } },
    ],
  });

  const project: LoadedProject = {
    rootDir,
    config: {
      schemaVersion: 1,
      name: 'Debug Test Project',
      defaultBrowser: 'chromium',
      defaultProfile: 'default',
      timeoutMs: 10000,
      retryCount: 0,
    },
    profiles: new Map([
      ['default', { name: 'default', variables: { baseUrl: 'http://localhost:3000' } }],
    ]),
    objects: new Map(),
    apiRequests: new Map(),
    checkpoints: new Map(),
    testCases: new Map([
      ['Test Cases/flow.tc.json', tc],
      [tc.id, tc],
    ]),
    testSuites: new Map(),
  };

  return { project, executed, registry };
}

describe('Phase 11 — Single Case, Step Filter, Debugger, and Static Validator', () => {
  it('runs a single test case directly, from a step, or only selected steps', async () => {
    const { project, executed, registry } = await makeMockProject();

    // 11.1 Full single case without any suite
    const full = await runSingleTestCase({ project, caseRef: 'Test Cases/flow.tc.json', registry });
    expect(full.status).toBe('passed');
    expect(executed).toEqual(['one', 'two', 'three', 'four']);

    // 11.2 Run from step-3
    executed.length = 0;
    const fromRes = await runSingleTestCase({
      project,
      caseRef: 'Test Cases/flow.tc.json',
      registry,
      fromStepId: 'step-3',
    });
    expect(fromRes.status).toBe('passed');
    expect(executed).toEqual(['three', 'four']);
    expect(
      fromRes.cases[0]?.steps.filter((s) => s.status === 'skipped').map((s) => s.stepId),
    ).toEqual(['step-1', 'step-2']);

    // 11.2 Run only selected steps
    executed.length = 0;
    const selRes = await runSingleTestCase({
      project,
      caseRef: 'Test Cases/flow.tc.json',
      registry,
      stepIds: ['step-2', 'step-4'],
    });
    expect(selRes.status).toBe('passed');
    expect(executed).toEqual(['two', 'four']);
  });

  it('pauses at breakpoint, exposes runtime & profile variables, steps over, and resumes', async () => {
    const { project, executed, registry } = await makeMockProject();
    const dbg = new DebugController(['step-2']);
    const eventBus = new EventBus();
    const pausedEvents: Array<Extract<EngineEvent, { type: 'debug:paused' }>> = [];

    eventBus.subscribe((ev) => {
      if (ev.type === 'debug:paused') {
        pausedEvents.push(ev);
        if (ev.stepId === 'step-2') {
          // Step-1 already set token='abc'; stepOver to step-3
          setTimeout(() => dbg.stepOver(), 10);
        } else if (ev.stepId === 'step-3') {
          // Step-2 set stage='mid'; resume through step-4
          setTimeout(() => dbg.resume(), 10);
        }
      }
    });

    const result = await runSingleTestCase({
      project,
      caseRef: 'Test Cases/flow.tc.json',
      registry,
      eventBus,
      debugger: dbg,
    });

    expect(result.status).toBe('passed');
    expect(executed).toEqual(['one', 'two', 'three', 'four']);
    expect(pausedEvents.map((p) => [p.stepId, p.reason])).toEqual([
      ['step-2', 'breakpoint'],
      ['step-3', 'step'],
    ]);
    // Sensitive variable names (like "token") are automatically masked in watch events
    expect(pausedEvents[0]?.variables.token).toBe('***');
    expect(pausedEvents[0]?.profileVariables.baseUrl).toBe('http://localhost:3000');
    expect(pausedEvents[1]?.variables.stage).toBe('mid');
  });

  it('detects static validation errors and warnings accurately', () => {
    const tc = TestCaseSchema.parse({
      id: 'tc-bad',
      name: 'Invalid Case',
      steps: [
        { id: 'step-1', keyword: 'click', args: { objectId: 'missingBtn' } },
        { id: 'step-2', keyword: 'setText', args: { selector: '#u' } },
        { id: 'step-2', keyword: 'unknownKeyword', args: {} },
        { id: 'step-4', keyword: 'navigateTo', args: { url: '${unsetUrl}' } },
      ],
    });

    const issues = validateTestCaseStatic(tc, {
      file: 'Test Cases/bad.tc.json',
      knownKeywords: ['click', 'setText', 'navigateTo'],
      objectIds: ['btnLogin'],
      profileVariableNames: ['baseUrl'],
    });

    expect(
      issues.some(
        (i) => i.severity === 'error' && i.stepId === 'step-1' && /missingBtn/.test(i.message),
      ),
    ).toBe(true);
    expect(
      issues.some((i) => i.severity === 'error' && i.stepId === 'step-2' && /text/.test(i.message)),
    ).toBe(true);
    expect(
      issues.some(
        (i) => i.severity === 'error' && i.stepId === 'step-2' && /unknownKeyword/.test(i.message),
      ),
    ).toBe(true);
    expect(issues.some((i) => i.severity === 'warning' && /duplikat/i.test(i.message))).toBe(true);
    expect(issues.some((i) => i.severity === 'warning' && /unsetUrl/.test(i.message))).toBe(true);
  });
});

import type { TestCase } from '@skena/schema';
import type { LogLevel } from './events.js';
import { importTypeScriptSource } from './ts-loader.js';
import type { ExecutionContext, KeywordResult } from './types.js';

export interface ScriptStepOptions {
  id?: string;
  description?: string;
  enabled?: boolean;
  continueOnFailure?: boolean;
}

export interface SkenaScriptApi {
  step: (
    keyword: string,
    args?: Record<string, unknown>,
    options?: ScriptStepOptions,
  ) => Promise<KeywordResult>;
  callTestCase: (
    testCaseRef: string,
    params?: Record<string, unknown>,
    outputs?: Record<string, string>,
  ) => Promise<void>;
  cond: (expression: string) => boolean;
  vars: Record<string, unknown>;
  GlobalVariable: Record<string, unknown>;
  log: (level: LogLevel, message: string) => void;
  ctx: ExecutionContext;
}

export async function executeScriptTestCase(
  testCase: TestCase,
  source: string,
  api: SkenaScriptApi,
): Promise<void> {
  const hasExportDefault = /\bexport\s+default\b/.test(source);
  const runnableSource = hasExportDefault
    ? source
    : `export default async function run({ step, callTestCase, cond, vars, GlobalVariable, log, ctx }: any) {\n${source}\n}`;

  const mod = await importTypeScriptSource(runnableSource, `${testCase.id}.ts`);
  const runnerFn = mod.default;
  if (typeof runnerFn !== 'function') {
    throw new Error(
      `Script for Test Case "${testCase.name}" must export a default async function run(api)`,
    );
  }

  await (runnerFn as (a: SkenaScriptApi) => Promise<void>)(api);
}

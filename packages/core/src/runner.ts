import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { BrowserType, TestCase, TestStep, TestSuite } from '@skena/schema';
import { loadCustomKeywords } from './custom-keywords.js';
import { loadTestData, type DataRow } from './data-loader.js';
import type { DebugController } from './debugger.js';
import { EventBus } from './event-bus.js';
import type { LogLevel, RunStatus } from './events.js';
import { evaluateCondition, evaluateExpression } from './expression.js';
import { loadProjectListeners, type TestListener } from './listeners.js';
import { loadProjectPlugins } from './plugin-sdk.js';
import type { KeywordRegistry } from './registry.js';
import { executeScriptTestCase, type SkenaScriptApi } from './script-runner.js';
import {
  collectSecretValues,
  isSensitiveKey,
  maskSecretsInEvent,
  maskSecretsInString,
} from './secrets-masker.js';
import type {
  CaseRunResult,
  ExecutionContext,
  GridConfig,
  KeywordResult,
  LoadedProject,
  StepRunResult,
  SuiteRunResult,
} from './types.js';
import { resolveVariables } from './variables.js';

const MAX_LOOP_ITERATIONS = 1000;
const MAX_CALL_DEPTH = 10;

export interface StepFilterOptions {
  fromStepId?: string;
  stepIds?: string[];
}

export interface RunSuiteOptions {
  project: LoadedProject;
  suiteRef: string;
  registry: KeywordRegistry;
  eventBus?: EventBus;
  browser?: BrowserType;
  browserExecutablePath?: string;
  profileName?: string;
  headless?: boolean;
  recordTrace?: boolean;
  recordVideo?: boolean;
  recordHar?: boolean;
  grid?: GridConfig;
  selfHealing?: boolean;
  reportDir?: string;
  variableOverrides?: Record<string, unknown>;
  workers?: number;
  signal?: AbortSignal;
  debugger?: DebugController;
}

export interface RunSingleCaseOptions {
  project: LoadedProject;
  caseRef: string;
  registry: KeywordRegistry;
  eventBus?: EventBus;
  browser?: BrowserType;
  browserExecutablePath?: string;
  profileName?: string;
  headless?: boolean;
  recordTrace?: boolean;
  recordVideo?: boolean;
  recordHar?: boolean;
  grid?: GridConfig;
  selfHealing?: boolean;
  reportDir?: string;
  variableOverrides?: Record<string, unknown>;
  fromStepId?: string;
  stepIds?: string[];
  signal?: AbortSignal;
  debugger?: DebugController;
}

function nowIso(): string {
  return new Date().toISOString();
}

function sanitizeFilename(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function safeResolveInProject(projectDir: string, relPath: string): string {
  const root = resolve(projectDir);
  const full = resolve(root, relPath);
  if (full !== root && !full.startsWith(`${root}\\`) && !full.startsWith(`${root}/`)) {
    throw new Error('Path traversal is not allowed');
  }
  return full;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Timeout after ${timeoutMs}ms in ${label}`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

function parseJsonOrRecord(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    const parsed = JSON.parse(trimmed) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    throw new Error(`Expected JSON object, got: ${trimmed}`);
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

function parseOutputsMapping(raw: unknown): Record<string, string> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) out[k] = String(v);
      return out;
    }
    const out: Record<string, string> = {};
    for (const part of trimmed.split(',')) {
      const seg = part.trim();
      if (!seg) continue;
      const [src, dest] = seg.split(':').map((s) => s.trim());
      if (src) out[src] = dest || src;
    }
    return out;
  }
  if (Array.isArray(raw)) {
    const out: Record<string, string> = {};
    for (const item of raw) out[String(item)] = String(item);
    return out;
  }
  if (typeof raw === 'object') {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) out[k] = String(v);
    return out;
  }
  return {};
}

interface StepRuntimeState {
  caseId: string;
  attempts: number;
  stepResults: StepRunResult[];
  caseStatus: RunStatus;
  globalStepCounter: number;
}

async function captureFailureScreenshot(
  ctx: ExecutionContext,
  caseId: string,
  stepId: string,
  attempts: number,
): Promise<string | undefined> {
  if (!ctx.captureScreenshot) return undefined;
  try {
    const screenshotsDir = join(ctx.reportDir, 'screenshots');
    await mkdir(screenshotsDir, { recursive: true });
    const candidatePath = join(
      screenshotsDir,
      `${sanitizeFilename(caseId)}_${sanitizeFilename(stepId)}_attempt${attempts}.png`,
    );
    const captured = await ctx.captureScreenshot(candidatePath);
    return captured ? candidatePath : undefined;
  } catch {
    return undefined;
  }
}

async function executeLeafKeyword(
  step: TestStep,
  ctx: ExecutionContext,
  registry: KeywordRegistry,
  state: StepRuntimeState,
  stepIndex: number,
): Promise<{ ok: true; result: KeywordResult } | { ok: false; error: string }> {
  if (ctx.debugger) {
    await ctx.debugger.beforeStep(state.caseId, step.id, stepIndex, step.keyword, ctx);
    if (ctx.signal?.aborted) {
      state.caseStatus = 'aborted';
      return { ok: false, error: 'Aborted' };
    }
  }

  const stepStart = Date.now();
  ctx.emit({
    type: 'step:start',
    timestamp: nowIso(),
    caseId: state.caseId,
    stepId: step.id,
    keyword: step.keyword,
  });

  const maskText = (value?: string): string | undefined => {
    if (!value) return value;
    const secrets = ctx.secretValues;
    return secrets && secrets.size > 0 ? maskSecretsInString(value, secrets) : value;
  };

  try {
    const resolvedArgs = resolveVariables(step.args, ctx.variables);
    const result = await withTimeout(
      registry.execute(step.keyword, ctx, resolvedArgs),
      ctx.defaultTimeoutMs,
      `step "${step.id}" (${step.keyword})`,
    );

    const durationMs = Date.now() - stepStart;
    if (result.status === 'failed') {
      throw new Error(result.message ?? `Keyword "${step.keyword}" returned failed status`);
    }

    const safeMessage = maskText(result.message);
    state.stepResults.push({
      stepId: step.id,
      keyword: step.keyword,
      description: step.description,
      status: 'passed',
      durationMs,
      message: safeMessage,
    });

    ctx.emit({
      type: 'step:pass',
      timestamp: nowIso(),
      caseId: state.caseId,
      stepId: step.id,
      durationMs,
      message: safeMessage,
    });

    return { ok: true, result };
  } catch (err) {
    const durationMs = Date.now() - stepStart;
    const rawErrorMessage = err instanceof Error ? err.message : String(err);
    const errorMessage = maskText(rawErrorMessage) ?? rawErrorMessage;
    const screenshotPath = await captureFailureScreenshot(
      ctx,
      state.caseId,
      step.id,
      state.attempts,
    );

    state.stepResults.push({
      stepId: step.id,
      keyword: step.keyword,
      description: step.description,
      status: 'failed',
      durationMs,
      error: errorMessage,
      screenshotPath,
    });

    ctx.emit({
      type: 'step:fail',
      timestamp: nowIso(),
      caseId: state.caseId,
      stepId: step.id,
      durationMs,
      error: errorMessage,
      screenshotPath,
    });

    return { ok: false, error: errorMessage };
  }
}

async function executeChildTestCase(
  targetRef: string,
  rawParams: unknown,
  rawOutputs: unknown,
  parentCtx: ExecutionContext,
  registry: KeywordRegistry,
  state: StepRuntimeState,
): Promise<void> {
  const testCases = parentCtx.testCases;
  if (!testCases) {
    throw new Error('callTestCase requires loaded project testCases in ExecutionContext');
  }

  const normalized = targetRef.replace(/\\/g, '/');
  const childCase = testCases.get(normalized);
  if (!childCase) {
    throw new Error(`Called Test Case "${targetRef}" not found in project`);
  }

  const callStack = parentCtx.callStack ?? new Set<string>();
  if (callStack.has(childCase.id)) {
    throw new Error(`Circular callTestCase detected for "${childCase.id}"`);
  }
  if (callStack.size >= MAX_CALL_DEPTH) {
    throw new Error(`Maximum callTestCase nesting depth (${MAX_CALL_DEPTH}) exceeded`);
  }

  const params = resolveVariables(parseJsonOrRecord(rawParams), parentCtx.variables);
  const outputs = parseOutputsMapping(rawOutputs);
  const nextCallStack = new Set(callStack);
  nextCallStack.add(childCase.id);

  // Child shares services (browser page, API state, desktop sidecar) and cleanupHooks,
  // with isolated local variables seeded from parent + params.
  const childCtx: ExecutionContext = {
    ...parentCtx,
    variables: { ...parentCtx.variables, ...params },
    callStack: nextCallStack,
  };

  if (childCase.mode === 'script') {
    await runScriptBody(childCase, childCtx, registry, state);
  } else {
    const childStatus = await executeStepList(childCase.steps, childCtx, registry, state, {
      rethrowOnFailure: true,
    });
    if (childStatus === 'aborted') {
      state.caseStatus = 'aborted';
      return;
    }
  }

  for (const [childKey, parentKey] of Object.entries(outputs)) {
    if (Object.prototype.hasOwnProperty.call(childCtx.variables, childKey)) {
      parentCtx.variables[parentKey] = childCtx.variables[childKey];
    }
  }
}

async function executeStepList(
  steps: readonly TestStep[],
  ctx: ExecutionContext,
  registry: KeywordRegistry,
  state: StepRuntimeState,
  opts: {
    startIndex?: number;
    selectedStepIds?: Set<string> | null;
    rethrowOnFailure?: boolean;
  } = {},
): Promise<'ok' | 'failed' | 'aborted'> {
  const startIndex = opts.startIndex ?? 0;
  const selectedStepIds = opts.selectedStepIds ?? null;

  for (let idx = 0; idx < steps.length; idx++) {
    const step = steps[idx]!;
    if (ctx.signal?.aborted) {
      state.caseStatus = 'aborted';
      return 'aborted';
    }

    const excludedByFilter =
      idx < startIndex || (selectedStepIds !== null && !selectedStepIds.has(step.id));

    if (!step.enabled || excludedByFilter) {
      state.stepResults.push({
        stepId: step.id,
        keyword: step.keyword,
        description: step.description,
        status: 'skipped',
        durationMs: 0,
      });
      continue;
    }

    // --- Built-in Control Flow & Modular Keywords (Phase 12.1 & 12.2) ---
    if (step.keyword === 'setVariable') {
      if (ctx.debugger) {
        await ctx.debugger.beforeStep(state.caseId, step.id, idx, step.keyword, ctx);
        if (ctx.signal?.aborted) {
          state.caseStatus = 'aborted';
          return 'aborted';
        }
      }
      const stepStart = Date.now();
      ctx.emit({
        type: 'step:start',
        timestamp: nowIso(),
        caseId: state.caseId,
        stepId: step.id,
        keyword: step.keyword,
      });
      try {
        const varName = String(resolveVariables(step.args.name ?? '', ctx.variables)).trim();
        if (!varName) throw new Error('setVariable requires non-empty "name"');
        const rawValue = step.args.value;
        const finalValue =
          typeof rawValue === 'string' && rawValue.startsWith('=')
            ? evaluateExpression(rawValue.slice(1), ctx.variables, ctx.profile.variables)
            : resolveVariables(rawValue, ctx.variables);
        ctx.variables[varName] = finalValue;
        if (isSensitiveKey(varName) && typeof finalValue === 'string' && finalValue.length >= 3) {
          ctx.secretValues?.add(finalValue);
        }
        const durationMs = Date.now() - stepStart;
        const message = isSensitiveKey(varName)
          ? `${varName} = "***"`
          : `${varName} = ${JSON.stringify(finalValue)}`;
        state.stepResults.push({
          stepId: step.id,
          keyword: step.keyword,
          description: step.description,
          status: 'passed',
          durationMs,
          message,
        });
        ctx.emit({
          type: 'step:pass',
          timestamp: nowIso(),
          caseId: state.caseId,
          stepId: step.id,
          durationMs,
          message,
        });
      } catch (err) {
        const durationMs = Date.now() - stepStart;
        const errorMessage = err instanceof Error ? err.message : String(err);
        state.stepResults.push({
          stepId: step.id,
          keyword: step.keyword,
          description: step.description,
          status: 'failed',
          durationMs,
          error: errorMessage,
        });
        ctx.emit({
          type: 'step:fail',
          timestamp: nowIso(),
          caseId: state.caseId,
          stepId: step.id,
          durationMs,
          error: errorMessage,
        });
        if (opts.rethrowOnFailure) throw new Error(errorMessage);
        state.caseStatus = 'failed';
        if (!step.continueOnFailure) return 'failed';
      }
      continue;
    }

    if (step.keyword === 'if') {
      const stepStart = Date.now();
      const condition = String(step.args.condition ?? '');
      ctx.emit({
        type: 'step:start',
        timestamp: nowIso(),
        caseId: state.caseId,
        stepId: step.id,
        keyword: 'if',
      });
      let matched = false;
      try {
        matched = evaluateCondition(condition, ctx.variables, ctx.profile.variables);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        ctx.emit({
          type: 'step:fail',
          timestamp: nowIso(),
          caseId: state.caseId,
          stepId: step.id,
          durationMs: Date.now() - stepStart,
          error: msg,
        });
        state.stepResults.push({
          stepId: step.id,
          keyword: 'if',
          description: step.description,
          status: 'failed',
          durationMs: Date.now() - stepStart,
          error: msg,
        });
        if (opts.rethrowOnFailure) throw new Error(msg);
        state.caseStatus = 'failed';
        if (!step.continueOnFailure) return 'failed';
        continue;
      }

      const branchLabel = matched ? 'true -> then' : 'false -> else';
      ctx.emit({
        type: 'step:pass',
        timestamp: nowIso(),
        caseId: state.caseId,
        stepId: step.id,
        durationMs: Date.now() - stepStart,
        message: `${condition} (${branchLabel})`,
      });
      state.stepResults.push({
        stepId: step.id,
        keyword: 'if',
        description: step.description,
        status: 'passed',
        durationMs: Date.now() - stepStart,
        message: `${condition} (${branchLabel})`,
      });

      const branchSteps = matched ? (step.steps ?? []) : (step.elseSteps ?? []);
      if (branchSteps.length > 0) {
        const branchStatus = await executeStepList(branchSteps, ctx, registry, state, {
          rethrowOnFailure: opts.rethrowOnFailure,
        });
        if (branchStatus !== 'ok') return branchStatus;
      }
      continue;
    }

    if (step.keyword === 'for') {
      const stepStart = Date.now();
      const variable = String(step.args.variable ?? 'i').trim() || 'i';
      const bodySteps = step.steps ?? [];
      ctx.emit({
        type: 'step:start',
        timestamp: nowIso(),
        caseId: state.caseId,
        stepId: step.id,
        keyword: 'for',
      });

      let values: unknown[] = [];
      if (step.args.items !== undefined && step.args.items !== '') {
        const resolvedItems = resolveVariables(step.args.items, ctx.variables);
        if (Array.isArray(resolvedItems)) {
          values = resolvedItems;
        } else if (typeof resolvedItems === 'string') {
          const trimmed = resolvedItems.trim();
          if (trimmed.startsWith('[')) {
            values = JSON.parse(trimmed) as unknown[];
          } else {
            values = trimmed
              .split(',')
              .map((v) => v.trim())
              .filter(Boolean);
          }
        }
      } else {
        const start = Number(resolveVariables(step.args.start ?? 0, ctx.variables));
        const end = Number(resolveVariables(step.args.end ?? 0, ctx.variables));
        const increment = Number(resolveVariables(step.args.step ?? 1, ctx.variables)) || 1;
        if (increment > 0) {
          for (let n = start; n < end && values.length < MAX_LOOP_ITERATIONS; n += increment) {
            values.push(n);
          }
        } else {
          for (let n = start; n > end && values.length < MAX_LOOP_ITERATIONS; n += increment) {
            values.push(n);
          }
        }
      }

      if (values.length > MAX_LOOP_ITERATIONS) {
        values = values.slice(0, MAX_LOOP_ITERATIONS);
      }

      ctx.emit({
        type: 'step:pass',
        timestamp: nowIso(),
        caseId: state.caseId,
        stepId: step.id,
        durationMs: Date.now() - stepStart,
        message: `for ${variable} (${values.length} iteration(s))`,
      });
      state.stepResults.push({
        stepId: step.id,
        keyword: 'for',
        description: step.description,
        status: 'passed',
        durationMs: Date.now() - stepStart,
        message: `for ${variable} (${values.length} iteration(s))`,
      });

      for (const val of values) {
        ctx.variables[variable] = val;
        const iterStatus = await executeStepList(bodySteps, ctx, registry, state, {
          rethrowOnFailure: opts.rethrowOnFailure,
        });
        if (iterStatus !== 'ok') return iterStatus;
      }
      continue;
    }

    if (step.keyword === 'while') {
      const stepStart = Date.now();
      const condition = String(step.args.condition ?? '');
      const maxIter = Math.min(
        MAX_LOOP_ITERATIONS,
        Math.max(1, Number(step.args.maxIterations ?? 100) || 100),
      );
      const bodySteps = step.steps ?? [];
      ctx.emit({
        type: 'step:start',
        timestamp: nowIso(),
        caseId: state.caseId,
        stepId: step.id,
        keyword: 'while',
      });

      let iterations = 0;
      let loopFailed = false;
      while (iterations < maxIter) {
        if (ctx.signal?.aborted) {
          state.caseStatus = 'aborted';
          return 'aborted';
        }
        const condOk = evaluateCondition(condition, ctx.variables, ctx.profile.variables);
        if (!condOk) break;
        iterations++;
        const iterStatus = await executeStepList(bodySteps, ctx, registry, state, {
          rethrowOnFailure: opts.rethrowOnFailure,
        });
        if (iterStatus !== 'ok') {
          loopFailed = true;
          return iterStatus;
        }
      }

      if (!loopFailed) {
        const durationMs = Date.now() - stepStart;
        ctx.emit({
          type: 'step:pass',
          timestamp: nowIso(),
          caseId: state.caseId,
          stepId: step.id,
          durationMs,
          message: `while (${condition}) completed after ${iterations} iteration(s)`,
        });
        state.stepResults.push({
          stepId: step.id,
          keyword: 'while',
          description: step.description,
          status: 'passed',
          durationMs,
          message: `while (${condition}) completed after ${iterations} iteration(s)`,
        });
      }
      continue;
    }

    if (step.keyword === 'try') {
      const stepStart = Date.now();
      const errorVar = String(step.args.errorVar ?? 'lastError').trim() || 'lastError';
      ctx.emit({
        type: 'step:start',
        timestamp: nowIso(),
        caseId: state.caseId,
        stepId: step.id,
        keyword: 'try',
      });

      let caughtError: string | null = null;
      let unhandledError: Error | null = null;

      try {
        await executeStepList(step.steps ?? [], ctx, registry, state, {
          rethrowOnFailure: true,
        });
      } catch (err) {
        caughtError = err instanceof Error ? err.message : String(err);
        if (step.catchSteps && step.catchSteps.length > 0) {
          ctx.variables[errorVar] = caughtError;
          ctx.log('warn', `try/${step.id} caught error into "${errorVar}": ${caughtError}`);
          try {
            await executeStepList(step.catchSteps, ctx, registry, state, {
              rethrowOnFailure: true,
            });
          } catch (catchErr) {
            unhandledError = catchErr instanceof Error ? catchErr : new Error(String(catchErr));
          }
        } else {
          unhandledError = new Error(caughtError);
        }
      } finally {
        if (step.finallySteps && step.finallySteps.length > 0) {
          await executeStepList(step.finallySteps, ctx, registry, state, {
            rethrowOnFailure: false,
          });
        }
      }

      const durationMs = Date.now() - stepStart;
      if (unhandledError) {
        ctx.emit({
          type: 'step:fail',
          timestamp: nowIso(),
          caseId: state.caseId,
          stepId: step.id,
          durationMs,
          error: unhandledError.message,
        });
        state.stepResults.push({
          stepId: step.id,
          keyword: 'try',
          description: step.description,
          status: 'failed',
          durationMs,
          error: unhandledError.message,
        });
        if (opts.rethrowOnFailure) throw unhandledError;
        state.caseStatus = 'failed';
        if (!step.continueOnFailure) return 'failed';
      } else {
        const msg = caughtError ? `Recovered via catch (${errorVar})` : 'Try block succeeded';
        ctx.emit({
          type: 'step:pass',
          timestamp: nowIso(),
          caseId: state.caseId,
          stepId: step.id,
          durationMs,
          message: msg,
        });
        state.stepResults.push({
          stepId: step.id,
          keyword: 'try',
          description: step.description,
          status: 'passed',
          durationMs,
          message: msg,
        });
      }
      continue;
    }

    if (step.keyword === 'callTestCase') {
      if (ctx.debugger) {
        await ctx.debugger.beforeStep(state.caseId, step.id, idx, step.keyword, ctx);
        if (ctx.signal?.aborted) {
          state.caseStatus = 'aborted';
          return 'aborted';
        }
      }
      const stepStart = Date.now();
      const targetRef = String(resolveVariables(step.args.testCase ?? '', ctx.variables)).trim();
      ctx.emit({
        type: 'step:start',
        timestamp: nowIso(),
        caseId: state.caseId,
        stepId: step.id,
        keyword: 'callTestCase',
      });
      try {
        if (!targetRef) throw new Error('callTestCase requires "testCase" path or ID');
        await executeChildTestCase(
          targetRef,
          step.args.params,
          step.args.outputs,
          ctx,
          registry,
          state,
        );
        const durationMs = Date.now() - stepStart;
        ctx.emit({
          type: 'step:pass',
          timestamp: nowIso(),
          caseId: state.caseId,
          stepId: step.id,
          durationMs,
          message: `Called ${targetRef}`,
        });
        state.stepResults.push({
          stepId: step.id,
          keyword: 'callTestCase',
          description: step.description,
          status: 'passed',
          durationMs,
          message: `Called ${targetRef}`,
        });
      } catch (err) {
        const durationMs = Date.now() - stepStart;
        const errorMessage = err instanceof Error ? err.message : String(err);
        ctx.emit({
          type: 'step:fail',
          timestamp: nowIso(),
          caseId: state.caseId,
          stepId: step.id,
          durationMs,
          error: errorMessage,
        });
        state.stepResults.push({
          stepId: step.id,
          keyword: 'callTestCase',
          description: step.description,
          status: 'failed',
          durationMs,
          error: errorMessage,
        });
        if (opts.rethrowOnFailure) throw new Error(errorMessage);
        state.caseStatus = 'failed';
        if (!step.continueOnFailure) return 'failed';
      }
      continue;
    }

    // --- Regular Keyword Step ---
    const outcome = await executeLeafKeyword(step, ctx, registry, state, idx);
    if (!outcome.ok) {
      if (ctx.signal?.aborted) return 'aborted';
      if (opts.rethrowOnFailure) throw new Error(outcome.error);
      state.caseStatus = 'failed';
      if (!step.continueOnFailure) return 'failed';
    }
  }

  return 'ok';
}

async function runScriptBody(
  testCase: TestCase,
  ctx: ExecutionContext,
  registry: KeywordRegistry,
  state: StepRuntimeState,
): Promise<void> {
  let scriptSource = testCase.script;
  if (!scriptSource && testCase.scriptPath) {
    const full = safeResolveInProject(ctx.projectDir, testCase.scriptPath);
    scriptSource = await readFile(full, 'utf-8');
  }
  if (!scriptSource?.trim()) {
    throw new Error(`Test Case "${testCase.name}" is in script mode but has no script content`);
  }

  const api: SkenaScriptApi = {
    step: async (keyword, args = {}, options = {}) => {
      if (ctx.signal?.aborted) {
        state.caseStatus = 'aborted';
        throw new Error('Execution aborted');
      }
      const stepIdx = state.globalStepCounter++;
      const stepObj: TestStep = {
        id: options.id ?? `script-step-${stepIdx + 1}`,
        keyword,
        args,
        description: options.description,
        enabled: options.enabled ?? true,
        continueOnFailure: options.continueOnFailure ?? false,
      };
      if (!stepObj.enabled) {
        state.stepResults.push({
          stepId: stepObj.id,
          keyword: stepObj.keyword,
          description: stepObj.description,
          status: 'skipped',
          durationMs: 0,
        });
        return { status: 'passed', message: 'skipped' };
      }

      const outcome = await executeLeafKeyword(stepObj, ctx, registry, state, stepIdx);
      if (!outcome.ok) {
        if (!stepObj.continueOnFailure) {
          throw new Error(outcome.error);
        }
        state.caseStatus = 'failed';
        return { status: 'failed', message: outcome.error };
      }
      return outcome.result;
    },
    callTestCase: async (testCaseRef, params = {}, outputs) => {
      await executeChildTestCase(testCaseRef, params, outputs, ctx, registry, state);
    },
    vars: ctx.variables,
    GlobalVariable: ctx.profile.variables,
    log: ctx.log,
    ctx,
  };

  await executeScriptTestCase(testCase, scriptSource, api);
}

export async function runTestCase(
  testCase: TestCase,
  ctx: ExecutionContext,
  registry: KeywordRegistry,
  attempts: number,
  stepFilter?: StepFilterOptions,
): Promise<CaseRunResult> {
  const caseStart = Date.now();
  ctx.emit({
    type: 'case:start',
    timestamp: nowIso(),
    caseId: testCase.id,
    caseName: testCase.name,
  });

  const state: StepRuntimeState = {
    caseId: testCase.id,
    attempts,
    stepResults: [],
    caseStatus: 'passed',
    globalStepCounter: 0,
  };

  let tracePath: string | undefined;
  let videoPath: string | undefined;
  let harPath: string | undefined;

  try {
    if (testCase.mode === 'script' && (testCase.script?.trim() || testCase.scriptPath)) {
      try {
        await runScriptBody(testCase, ctx, registry, state);
      } catch (err) {
        if (ctx.signal?.aborted) {
          state.caseStatus = 'aborted';
        } else {
          state.caseStatus = 'failed';
          const msg = err instanceof Error ? err.message : String(err);
          const alreadyLogged = state.stepResults.some(
            (s) => s.status === 'failed' && s.error === msg,
          );
          if (!alreadyLogged) {
            state.stepResults.push({
              stepId: 'script',
              keyword: 'script',
              status: 'failed',
              durationMs: Date.now() - caseStart,
              error: msg,
            });
            ctx.emit({
              type: 'step:fail',
              timestamp: nowIso(),
              caseId: testCase.id,
              stepId: 'script',
              durationMs: Date.now() - caseStart,
              error: msg,
            });
          }
        }
      }
    } else {
      let startIndex = 0;
      if (stepFilter?.fromStepId) {
        const foundIdx = testCase.steps.findIndex((s) => s.id === stepFilter.fromStepId);
        if (foundIdx < 0) {
          throw new Error(
            `Step "${stepFilter.fromStepId}" not found in Test Case "${testCase.name}"`,
          );
        }
        startIndex = foundIdx;
      }
      const selectedStepIds =
        stepFilter?.stepIds && stepFilter.stepIds.length > 0 ? new Set(stepFilter.stepIds) : null;

      await executeStepList(testCase.steps, ctx, registry, state, {
        startIndex,
        selectedStepIds,
      });
    }
  } finally {
    if (ctx.finalizeCaseArtifacts) {
      try {
        const artifacts = await ctx.finalizeCaseArtifacts(testCase.id, attempts);
        tracePath = artifacts.tracePath;
        videoPath = artifacts.videoPath;
        harPath = artifacts.harPath;
      } catch {
        // Ignore artifact finalization errors.
      }
    }
    for (const cleanup of ctx.cleanupHooks.splice(0)) {
      try {
        await cleanup();
      } catch {
        // Ignore cleanup errors to preserve test result.
      }
    }
  }

  const durationMs = Date.now() - caseStart;
  ctx.emit({
    type: 'case:end',
    timestamp: nowIso(),
    caseId: testCase.id,
    status: state.caseStatus,
    durationMs,
  });

  return {
    caseId: testCase.id,
    caseName: testCase.name,
    status: state.caseStatus,
    durationMs,
    attempts,
    steps: state.stepResults,
    tracePath,
    videoPath,
    harPath,
    healedSelectors: ctx.healedSelectors.length > 0 ? [...ctx.healedSelectors] : undefined,
    visualDiffs: ctx.visualDiffs && ctx.visualDiffs.length > 0 ? [...ctx.visualDiffs] : undefined,
  };
}

async function loadExtensions(
  projectDir: string,
  registry: KeywordRegistry,
  log: (level: LogLevel, message: string) => void,
  pluginSpecs: readonly string[] = [],
): Promise<TestListener[]> {
  const extraListeners: TestListener[] = [];
  if (pluginSpecs.length > 0) {
    try {
      const loaded = await loadProjectPlugins(projectDir, pluginSpecs, registry, log);
      extraListeners.push(...loaded.listeners);
    } catch (err) {
      log(
        'error',
        `Failed to load Project Plugins: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw err;
    }
  }

  try {
    const customKws = await loadCustomKeywords(projectDir, registry);
    if (customKws.length > 0) {
      log('info', `Loaded ${customKws.length} custom keyword(s) from Keywords/`);
    }
  } catch (err) {
    log(
      'error',
      `Failed to load Custom Keywords: ${err instanceof Error ? err.message : String(err)}`,
    );
    throw err;
  }

  try {
    const listeners = await loadProjectListeners(projectDir);
    if (listeners.length > 0) {
      log('info', `Loaded ${listeners.length} test listener(s) from Listeners/`);
    }
    return [...extraListeners, ...listeners];
  } catch (err) {
    log(
      'error',
      `Failed to load Test Listeners: ${err instanceof Error ? err.message : String(err)}`,
    );
    throw err;
  }
}

function findCase(project: LoadedProject, caseRef: string): TestCase {
  const normalized = caseRef.replace(/\\/g, '/');
  const tc = project.testCases.get(normalized);
  if (!tc) {
    throw new Error(`Test Case "${caseRef}" not found in project "${project.config.name}"`);
  }
  return tc;
}

export async function runSingleTestCase(options: RunSingleCaseOptions): Promise<SuiteRunResult> {
  const { project, registry } = options;
  const eventBus = options.eventBus ?? new EventBus();
  const testCase = findCase(project, options.caseRef);

  const browser = options.browser ?? project.config.defaultBrowser;
  const profileName = options.profileName ?? project.config.defaultProfile;
  const profile = project.profiles.get(profileName);
  if (!profile) {
    throw new Error(`Profile "${profileName}" not found`);
  }

  const reportDir =
    options.reportDir ??
    join(project.rootDir, 'Reports', new Date().toISOString().replace(/[:.]/g, '-'));
  await mkdir(reportDir, { recursive: true });

  const emitLog = (level: LogLevel, message: string) => {
    eventBus.emit({ type: 'log', timestamp: nowIso(), level, message });
  };
  const listeners = await loadExtensions(
    project.rootDir,
    registry,
    emitLog,
    project.config.plugins ?? [],
  );

  const startedAt = nowIso();
  const suiteStart = Date.now();
  const syntheticSuiteId = `case-run:${testCase.id}`;
  const syntheticSuiteName = `Case: ${testCase.name}`;

  eventBus.emit({
    type: 'suite:start',
    timestamp: startedAt,
    suiteId: syntheticSuiteId,
    suiteName: syntheticSuiteName,
  });

  const sharedVariables: Record<string, unknown> = {
    ...profile.variables,
    ...(options.variableOverrides ?? {}),
  };

  for (const listener of listeners) {
    if (listener.beforeSuite) {
      await listener.beforeSuite({
        projectDir: project.rootDir,
        suiteId: syntheticSuiteId,
        suiteName: syntheticSuiteName,
        browser,
        profile: profileName,
        variables: sharedVariables,
        log: emitLog,
      });
    }
  }

  const secretValues = collectSecretValues([profile.variables, sharedVariables]);
  const maskedEmit = (event: Parameters<EventBus['emit']>[0]) => {
    eventBus.emit(maskSecretsInEvent(event, secretValues));
  };
  const maskedLog = (level: LogLevel, message: string) => {
    maskedEmit({ type: 'log', timestamp: nowIso(), level, message });
  };

  const ctx: ExecutionContext = {
    projectDir: project.rootDir,
    reportDir,
    browserType: browser,
    browserExecutablePath: options.browserExecutablePath,
    headless: options.headless ?? true,
    recordTrace: options.recordTrace ?? false,
    recordVideo: options.recordVideo ?? false,
    recordHar: options.recordHar ?? false,
    grid: options.grid,
    selfHealing: options.selfHealing ?? true,
    defaultTimeoutMs: project.config.timeoutMs,
    profile,
    variables: { ...sharedVariables },
    secretValues,
    objects: project.objects,
    apiRequests: project.apiRequests,
    checkpoints: project.checkpoints,
    testCases: project.testCases,
    callStack: new Set([testCase.id]),
    healedSelectors: [],
    visualDiffs: [],
    services: new Map(),
    emit: maskedEmit,
    log: maskedLog,
    cleanupHooks: [],
    signal: options.signal,
    debugger: options.debugger,
  };

  for (const listener of listeners) {
    if (listener.beforeTestCase) {
      await listener.beforeTestCase({
        projectDir: project.rootDir,
        suiteId: syntheticSuiteId,
        suiteName: syntheticSuiteName,
        testCase,
        variables: ctx.variables,
        log: emitLog,
      });
    }
  }

  const caseResult = await runTestCase(testCase, ctx, registry, 1, {
    fromStepId: options.fromStepId,
    stepIds: options.stepIds,
  });

  for (const listener of listeners) {
    if (listener.afterTestCase) {
      try {
        await listener.afterTestCase({
          projectDir: project.rootDir,
          suiteId: syntheticSuiteId,
          suiteName: syntheticSuiteName,
          testCase,
          variables: ctx.variables,
          log: emitLog,
          result: caseResult,
        });
      } catch (err) {
        emitLog(
          'warn',
          `Listener "${listener.name}" afterTestCase error: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  const finishedAt = nowIso();
  const durationMs = Date.now() - suiteStart;

  const suiteResult: SuiteRunResult = {
    suiteId: syntheticSuiteId,
    suiteName: syntheticSuiteName,
    projectName: project.config.name,
    browser,
    profile: profileName,
    status: caseResult.status,
    startedAt,
    finishedAt,
    durationMs,
    cases: [caseResult],
    healedSelectors: caseResult.healedSelectors,
    visualDiffs: caseResult.visualDiffs,
  };

  for (const listener of listeners) {
    if (listener.afterSuite) {
      try {
        await listener.afterSuite({
          projectDir: project.rootDir,
          suiteId: syntheticSuiteId,
          suiteName: syntheticSuiteName,
          browser,
          profile: profileName,
          variables: sharedVariables,
          log: emitLog,
          result: suiteResult,
        });
      } catch (err) {
        emitLog(
          'warn',
          `Listener "${listener.name}" afterSuite error: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  eventBus.emit({
    type: 'suite:end',
    timestamp: finishedAt,
    suiteId: syntheticSuiteId,
    status: caseResult.status,
    durationMs,
  });

  return suiteResult;
}

function findSuite(project: LoadedProject, suiteRef: string): TestSuite {
  const normalized = suiteRef.replace(/\\/g, '/');
  const suite = project.testSuites.get(normalized);
  if (!suite) {
    throw new Error(`Test Suite "${suiteRef}" not found in project "${project.config.name}"`);
  }
  return suite;
}

export async function runTestSuite(options: RunSuiteOptions): Promise<SuiteRunResult> {
  const { project, registry } = options;
  const eventBus = options.eventBus ?? new EventBus();
  const suite = findSuite(project, options.suiteRef);

  const browser = options.browser ?? suite.browser ?? project.config.defaultBrowser;
  const profileName = options.profileName ?? suite.profile ?? project.config.defaultProfile;
  const profile = project.profiles.get(profileName);
  if (!profile) {
    throw new Error(`Profile "${profileName}" not found`);
  }

  const reportDir =
    options.reportDir ??
    join(project.rootDir, 'Reports', new Date().toISOString().replace(/[:.]/g, '-'));
  await mkdir(reportDir, { recursive: true });

  const emitLog = (level: LogLevel, message: string) => {
    eventBus.emit({ type: 'log', timestamp: nowIso(), level, message });
  };
  const listeners = await loadExtensions(
    project.rootDir,
    registry,
    emitLog,
    project.config.plugins ?? [],
  );

  const maxRetries = suite.retryCount ?? project.config.retryCount;
  const startedAt = nowIso();
  const suiteStart = Date.now();

  eventBus.emit({
    type: 'suite:start',
    timestamp: startedAt,
    suiteId: suite.id,
    suiteName: suite.name,
  });

  const sharedSuiteVars: Record<string, unknown> = {
    ...profile.variables,
    ...(options.variableOverrides ?? {}),
  };

  for (const listener of listeners) {
    if (listener.beforeSuite) {
      await listener.beforeSuite({
        projectDir: project.rootDir,
        suiteId: suite.id,
        suiteName: suite.name,
        browser,
        profile: profileName,
        variables: sharedSuiteVars,
        log: emitLog,
      });
    }
  }

  const caseResults: CaseRunResult[] = [];
  let suiteStatus: RunStatus = 'passed';
  const workers = options.debugger ? 1 : Math.max(1, options.workers ?? suite.workers ?? 1);

  interface ScheduledInvocation {
    testCase: TestCase;
    rowVars: Record<string, unknown>;
  }

  const queue: ScheduledInvocation[] = [];
  for (const caseRef of suite.testCases) {
    const normalizedCaseRef = caseRef.replace(/\\/g, '/');
    const testCase = project.testCases.get(normalizedCaseRef);
    if (!testCase) {
      throw new Error(`Test Case "${caseRef}" referenced by suite "${suite.name}" not found`);
    }

    const binding = suite.dataBindings.find(
      (b) => b.testCase.replace(/\\/g, '/') === normalizedCaseRef || b.testCase === testCase.id,
    );

    if (binding) {
      const rows: DataRow[] = await loadTestData(
        project.rootDir,
        binding.dataFile,
        binding.sheetName,
      );
      rows.forEach((row, idx) => {
        const mappedVars: Record<string, unknown> = { ...row };
        for (const [varName, columnName] of Object.entries(binding.mapping)) {
          if (Object.prototype.hasOwnProperty.call(row, columnName)) {
            mappedVars[varName] = row[columnName];
          }
        }
        queue.push({
          testCase: {
            ...testCase,
            id: `${testCase.id}#${idx + 1}`,
            name: `${testCase.name} [row ${idx + 1}]`,
          },
          rowVars: mappedVars,
        });
      });
    } else {
      queue.push({ testCase, rowVars: {} });
    }
  }

  let nextIdx = 0;
  let stopRequested = false;

  const executeInvocation = async (
    inv: ScheduledInvocation,
  ): Promise<CaseRunResult | undefined> => {
    let finalCaseResult: CaseRunResult | undefined;
    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      const caseVars = { ...sharedSuiteVars, ...inv.rowVars };
      const secretValues = collectSecretValues([profile.variables, caseVars]);
      const maskedEmit = (event: Parameters<EventBus['emit']>[0]) => {
        eventBus.emit(maskSecretsInEvent(event, secretValues));
      };
      const maskedLog = (level: LogLevel, message: string) => {
        maskedEmit({ type: 'log', timestamp: nowIso(), level, message });
      };

      const ctx: ExecutionContext = {
        projectDir: project.rootDir,
        reportDir,
        browserType: browser,
        browserExecutablePath: options.browserExecutablePath,
        headless: options.headless ?? true,
        recordTrace: options.recordTrace ?? false,
        recordVideo: options.recordVideo ?? false,
        recordHar: options.recordHar ?? false,
        grid: options.grid,
        selfHealing: options.selfHealing ?? true,
        defaultTimeoutMs: project.config.timeoutMs,
        profile,
        variables: caseVars,
        secretValues,
        objects: project.objects,
        apiRequests: project.apiRequests,
        checkpoints: project.checkpoints,
        testCases: project.testCases,
        callStack: new Set([inv.testCase.id]),
        healedSelectors: [],
        visualDiffs: [],
        services: new Map(),
        emit: maskedEmit,
        log: maskedLog,
        cleanupHooks: [],
        signal: options.signal,
        debugger: options.debugger,
      };

      for (const listener of listeners) {
        if (listener.beforeTestCase) {
          await listener.beforeTestCase({
            projectDir: project.rootDir,
            suiteId: suite.id,
            suiteName: suite.name,
            testCase: inv.testCase,
            variables: ctx.variables,
            log: emitLog,
          });
        }
      }

      finalCaseResult = await runTestCase(inv.testCase, ctx, registry, attempt);

      for (const listener of listeners) {
        if (listener.afterTestCase) {
          try {
            await listener.afterTestCase({
              projectDir: project.rootDir,
              suiteId: suite.id,
              suiteName: suite.name,
              testCase: inv.testCase,
              variables: ctx.variables,
              log: emitLog,
              result: finalCaseResult,
            });
          } catch (err) {
            emitLog(
              'warn',
              `Listener "${listener.name}" afterTestCase error: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
      }

      if (finalCaseResult.status === 'passed' || finalCaseResult.status === 'aborted') {
        break;
      }
    }
    return finalCaseResult;
  };

  const resultsByIndex: Array<CaseRunResult | undefined> = new Array(queue.length);

  const workerFn = async () => {
    while (true) {
      if (options.signal?.aborted) {
        suiteStatus = 'aborted';
        return;
      }
      if (stopRequested) return;
      const idx = nextIdx++;
      if (idx >= queue.length) return;
      const inv = queue[idx]!;
      const res = await executeInvocation(inv);
      resultsByIndex[idx] = res;
      if (res?.status === 'aborted') {
        suiteStatus = 'aborted';
        stopRequested = true;
      } else if (res?.status === 'failed') {
        suiteStatus = 'failed';
        if (suite.stopOnFailure) {
          stopRequested = true;
        }
      }
    }
  };

  const workerCount = Math.min(workers, Math.max(1, queue.length));
  await Promise.all(Array.from({ length: workerCount }, () => workerFn()));

  for (const res of resultsByIndex) {
    if (res) caseResults.push(res);
  }

  const finishedAt = nowIso();
  const durationMs = Date.now() - suiteStart;
  const allHealed = caseResults.flatMap((c) => c.healedSelectors ?? []);
  const allVisualDiffs = caseResults.flatMap((c) => c.visualDiffs ?? []);

  const suiteResult: SuiteRunResult = {
    suiteId: suite.id,
    suiteName: suite.name,
    projectName: project.config.name,
    browser,
    profile: profileName,
    status: suiteStatus,
    startedAt,
    finishedAt,
    durationMs,
    cases: caseResults,
    healedSelectors: allHealed.length > 0 ? allHealed : undefined,
    visualDiffs: allVisualDiffs.length > 0 ? allVisualDiffs : undefined,
  };

  for (const listener of listeners) {
    if (listener.afterSuite) {
      try {
        await listener.afterSuite({
          projectDir: project.rootDir,
          suiteId: suite.id,
          suiteName: suite.name,
          browser,
          profile: profileName,
          variables: sharedSuiteVars,
          log: emitLog,
          result: suiteResult,
        });
      } catch (err) {
        emitLog(
          'warn',
          `Listener "${listener.name}" afterSuite error: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  eventBus.emit({
    type: 'suite:end',
    timestamp: finishedAt,
    suiteId: suite.id,
    status: suiteStatus,
    durationMs,
  });

  return suiteResult;
}

export interface RunCollectionOptions {
  project: LoadedProject;
  collectionRef: string;
  registry: KeywordRegistry;
  eventBus?: EventBus;
  browserExecutablePath?: string;
  headless?: boolean;
  recordTrace?: boolean;
  recordVideo?: boolean;
  recordHar?: boolean;
  grid?: GridConfig;
  selfHealing?: boolean;
  reportDir?: string;
  variableOverrides?: Record<string, unknown>;
  signal?: AbortSignal;
}

export async function runTestSuiteCollection(
  options: RunCollectionOptions,
): Promise<SuiteRunResult> {
  const { project, registry } = options;
  const eventBus = options.eventBus ?? new EventBus();
  const normalized = options.collectionRef.replace(/\\/g, '/');
  const collection = project.testSuiteCollections?.get(normalized);
  if (!collection) {
    throw new Error(`Test Suite Collection "${options.collectionRef}" not found`);
  }

  const reportDir =
    options.reportDir ??
    join(project.rootDir, 'Reports', new Date().toISOString().replace(/[:.]/g, '-'));
  await mkdir(reportDir, { recursive: true });

  const startedAt = nowIso();
  const colStart = Date.now();
  const enabledEntries = collection.entries.filter((e) => e.enabled);

  eventBus.emit({
    type: 'suite:start',
    timestamp: startedAt,
    suiteId: collection.id,
    suiteName: `Collection: ${collection.name}`,
  });

  const subResults: Array<SuiteRunResult | undefined> = new Array(enabledEntries.length);
  const runEntry = async (idx: number): Promise<void> => {
    const entry = enabledEntries[idx];
    if (!entry) return;
    const subBus = new EventBus();
    subBus.subscribe((ev) => {
      if (ev.type === 'suite:start' || ev.type === 'suite:end') {
        eventBus.emit({
          type: 'log',
          timestamp: ev.timestamp,
          level: 'info',
          message:
            ev.type === 'suite:start'
              ? `[Collection ${idx + 1}/${enabledEntries.length}] ▶ ${ev.suiteName} (${entry.browser} / ${entry.profile})`
              : `[Collection ${idx + 1}/${enabledEntries.length}] ■ ${entry.suiteRef}: ${ev.status.toUpperCase()} (${ev.durationMs}ms)`,
        });
        return;
      }
      eventBus.emit(ev);
    });
    const res = await runTestSuite({
      project,
      suiteRef: entry.suiteRef,
      registry,
      eventBus: subBus,
      browser: entry.browser,
      browserExecutablePath: options.browserExecutablePath,
      profileName: entry.profile,
      headless: options.headless,
      recordTrace: options.recordTrace,
      recordVideo: options.recordVideo,
      recordHar: options.recordHar,
      grid: options.grid,
      selfHealing: options.selfHealing,
      reportDir,
      variableOverrides: options.variableOverrides,
      signal: options.signal,
    });
    subResults[idx] = {
      ...res,
      cases: res.cases.map((c) => ({
        ...c,
        caseName: `${c.caseName} [${res.suiteName} · ${entry.browser} · ${entry.profile}]`,
      })),
    };
  };

  if (collection.executionMode === 'parallel') {
    const concurrency = Math.max(1, Math.min(collection.maxConcurrency, enabledEntries.length));
    let cursor = 0;
    const worker = async () => {
      while (cursor < enabledEntries.length) {
        if (options.signal?.aborted) break;
        const idx = cursor++;
        await runEntry(idx);
      }
    };
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  } else {
    for (let i = 0; i < enabledEntries.length; i++) {
      if (options.signal?.aborted) break;
      await runEntry(i);
    }
  }

  const finishedAt = nowIso();
  const durationMs = Date.now() - colStart;
  const completed = subResults.filter((r): r is SuiteRunResult => Boolean(r));
  const cases = completed.flatMap((r) => r.cases);
  const allHealed = completed.flatMap((r) => r.healedSelectors ?? []);
  const allVisualDiffs = completed.flatMap((r) => r.visualDiffs ?? []);
  const status: RunStatus = options.signal?.aborted
    ? 'aborted'
    : completed.some((r) => r.status === 'failed')
      ? 'failed'
      : 'passed';

  eventBus.emit({
    type: 'suite:end',
    timestamp: finishedAt,
    suiteId: collection.id,
    status,
    durationMs,
  });

  return {
    suiteId: collection.id,
    suiteName: collection.name,
    projectName: project.config.name,
    browser: enabledEntries[0]?.browser ?? project.config.defaultBrowser,
    profile: enabledEntries[0]?.profile ?? project.config.defaultProfile,
    status,
    startedAt,
    finishedAt,
    durationMs,
    cases,
    healedSelectors: allHealed.length > 0 ? allHealed : undefined,
    visualDiffs: allVisualDiffs.length > 0 ? allVisualDiffs : undefined,
  };
}

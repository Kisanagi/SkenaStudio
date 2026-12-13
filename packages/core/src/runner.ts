import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { BrowserType, TestCase, TestSuite } from '@skena/schema';
import { loadTestData, type DataRow } from './data-loader.js';
import type { DebugController } from './debugger.js';
import { EventBus } from './event-bus.js';
import type { LogLevel, RunStatus } from './events.js';
import type { KeywordRegistry } from './registry.js';
import type {
  CaseRunResult,
  ExecutionContext,
  LoadedProject,
  StepRunResult,
  SuiteRunResult,
} from './types.js';
import { resolveVariables } from './variables.js';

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

  let startIndex = 0;
  if (stepFilter?.fromStepId) {
    const foundIdx = testCase.steps.findIndex((s) => s.id === stepFilter.fromStepId);
    if (foundIdx < 0) {
      throw new Error(`Step "${stepFilter.fromStepId}" not found in Test Case "${testCase.name}"`);
    }
    startIndex = foundIdx;
  }
  const selectedStepIds =
    stepFilter?.stepIds && stepFilter.stepIds.length > 0 ? new Set(stepFilter.stepIds) : null;

  const stepResults: StepRunResult[] = [];
  let caseStatus: RunStatus = 'passed';
  let tracePath: string | undefined;
  let videoPath: string | undefined;

  try {
    for (let idx = 0; idx < testCase.steps.length; idx++) {
      const step = testCase.steps[idx]!;
      if (ctx.signal?.aborted) {
        caseStatus = 'aborted';
        break;
      }

      const excludedByFilter =
        idx < startIndex || (selectedStepIds !== null && !selectedStepIds.has(step.id));

      if (!step.enabled || excludedByFilter) {
        stepResults.push({
          stepId: step.id,
          keyword: step.keyword,
          description: step.description,
          status: 'skipped',
          durationMs: 0,
        });
        continue;
      }

      if (ctx.debugger) {
        await ctx.debugger.beforeStep(testCase.id, step.id, idx, step.keyword, ctx);
        if (ctx.signal?.aborted) {
          caseStatus = 'aborted';
          break;
        }
      }

      const stepStart = Date.now();
      ctx.emit({
        type: 'step:start',
        timestamp: nowIso(),
        caseId: testCase.id,
        stepId: step.id,
        keyword: step.keyword,
      });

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

        stepResults.push({
          stepId: step.id,
          keyword: step.keyword,
          description: step.description,
          status: 'passed',
          durationMs,
          message: result.message,
        });

        ctx.emit({
          type: 'step:pass',
          timestamp: nowIso(),
          caseId: testCase.id,
          stepId: step.id,
          durationMs,
          message: result.message,
        });
      } catch (err) {
        const durationMs = Date.now() - stepStart;
        const errorMessage = err instanceof Error ? err.message : String(err);
        let screenshotPath: string | undefined;

        if (ctx.captureScreenshot) {
          try {
            const screenshotsDir = join(ctx.reportDir, 'screenshots');
            await mkdir(screenshotsDir, { recursive: true });
            const candidatePath = join(
              screenshotsDir,
              `${sanitizeFilename(testCase.id)}_${sanitizeFilename(step.id)}_attempt${attempts}.png`,
            );
            const captured = await ctx.captureScreenshot(candidatePath);
            if (captured) {
              screenshotPath = candidatePath;
            }
          } catch {
            // Do not mask original step error if screenshot capture fails.
          }
        }

        stepResults.push({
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
          caseId: testCase.id,
          stepId: step.id,
          durationMs,
          error: errorMessage,
          screenshotPath,
        });

        caseStatus = 'failed';
        if (!step.continueOnFailure) {
          break;
        }
      }
    }
  } finally {
    if (ctx.finalizeCaseArtifacts) {
      try {
        const artifacts = await ctx.finalizeCaseArtifacts(testCase.id, attempts);
        tracePath = artifacts.tracePath;
        videoPath = artifacts.videoPath;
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
    status: caseStatus,
    durationMs,
  });

  return {
    caseId: testCase.id,
    caseName: testCase.name,
    status: caseStatus,
    durationMs,
    attempts,
    steps: stepResults,
    tracePath,
    videoPath,
    healedSelectors: ctx.healedSelectors.length > 0 ? [...ctx.healedSelectors] : undefined,
  };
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

  const ctx: ExecutionContext = {
    projectDir: project.rootDir,
    reportDir,
    browserType: browser,
    browserExecutablePath: options.browserExecutablePath,
    headless: options.headless ?? true,
    recordTrace: options.recordTrace ?? false,
    recordVideo: options.recordVideo ?? false,
    selfHealing: options.selfHealing ?? true,
    defaultTimeoutMs: project.config.timeoutMs,
    profile,
    variables: {
      ...profile.variables,
      ...(options.variableOverrides ?? {}),
    },
    objects: project.objects,
    apiRequests: project.apiRequests,
    checkpoints: project.checkpoints,
    healedSelectors: [],
    services: new Map(),
    emit: (event) => eventBus.emit(event),
    log: (level: LogLevel, message: string) => {
      eventBus.emit({
        type: 'log',
        timestamp: nowIso(),
        level,
        message,
      });
    },
    cleanupHooks: [],
    signal: options.signal,
    debugger: options.debugger,
  };

  const caseResult = await runTestCase(testCase, ctx, registry, 1, {
    fromStepId: options.fromStepId,
    stepIds: options.stepIds,
  });

  const finishedAt = nowIso();
  const durationMs = Date.now() - suiteStart;

  eventBus.emit({
    type: 'suite:end',
    timestamp: finishedAt,
    suiteId: syntheticSuiteId,
    status: caseResult.status,
    durationMs,
  });

  return {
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
  };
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

  const maxRetries = suite.retryCount ?? project.config.retryCount;
  const startedAt = nowIso();
  const suiteStart = Date.now();

  eventBus.emit({
    type: 'suite:start',
    timestamp: startedAt,
    suiteId: suite.id,
    suiteName: suite.name,
  });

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
      const ctx: ExecutionContext = {
        projectDir: project.rootDir,
        reportDir,
        browserType: browser,
        browserExecutablePath: options.browserExecutablePath,
        headless: options.headless ?? true,
        recordTrace: options.recordTrace ?? false,
        recordVideo: options.recordVideo ?? false,
        selfHealing: options.selfHealing ?? true,
        defaultTimeoutMs: project.config.timeoutMs,
        profile,
        variables: {
          ...profile.variables,
          ...inv.rowVars,
          ...(options.variableOverrides ?? {}),
        },
        objects: project.objects,
        apiRequests: project.apiRequests,
        checkpoints: project.checkpoints,
        healedSelectors: [],
        services: new Map(),
        emit: (event) => eventBus.emit(event),
        log: (level: LogLevel, message: string) => {
          eventBus.emit({
            type: 'log',
            timestamp: nowIso(),
            level,
            message,
          });
        },
        cleanupHooks: [],
        signal: options.signal,
        debugger: options.debugger,
      };

      finalCaseResult = await runTestCase(inv.testCase, ctx, registry, attempt);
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

  eventBus.emit({
    type: 'suite:end',
    timestamp: finishedAt,
    suiteId: suite.id,
    status: suiteStatus,
    durationMs,
  });

  const allHealed = caseResults.flatMap((c) => c.healedSelectors ?? []);

  return {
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
  };
}

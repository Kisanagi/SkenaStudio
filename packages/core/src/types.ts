import type {
  ApiRequest,
  BrowserType,
  Checkpoint,
  Profile,
  ProjectConfig,
  SelectorCandidate,
  TestCase,
  TestObject,
  TestSuite,
  TestSuiteCollection,
} from '@skena/schema';
import type { z } from 'zod';
import type { DebugController } from './debugger.js';
import type { EngineEvent, LogLevel, RunStatus } from './events.js';

export type KeywordCategory =
  'navigation' | 'action' | 'verification' | 'utility' | 'api' | 'database' | 'custom';

export interface KeywordResult {
  status: 'passed' | 'failed';
  message?: string;
  data?: unknown;
}

export interface ProjectLoadError {
  file: string;
  message: string;
}

export interface LoadedProject {
  rootDir: string;
  config: ProjectConfig;
  profiles: Map<string, Profile>;
  objects: Map<string, TestObject>;
  apiRequests: Map<string, ApiRequest>;
  checkpoints: Map<string, Checkpoint>;
  testCases: Map<string, TestCase>;
  testSuites: Map<string, TestSuite>;
  testSuiteCollections?: Map<string, TestSuiteCollection>;
  loadErrors?: ProjectLoadError[];
}

export interface HealedSelectorRecord {
  objectId: string;
  originalSelector: SelectorCandidate;
  healedSelector: SelectorCandidate;
  timestamp: string;
}

export interface VisualDiffRecord {
  name: string;
  baselinePath: string;
  actualPath: string;
  diffPath?: string;
  mismatchPixels: number;
  totalPixels: number;
  mismatchRatio: number;
  threshold: number;
  passed: boolean;
  isNewBaseline: boolean;
}

export interface GridConfig {
  provider: 'playwright-grid' | 'cdp' | 'browserstack' | 'saucelabs' | 'lambdatest';
  wsEndpoint?: string;
  username?: string;
  accessKey?: string;
  capabilities?: Record<string, unknown>;
}

export interface ExecutionContext {
  projectDir: string;
  reportDir: string;
  browserType: BrowserType;
  browserExecutablePath?: string;
  headless: boolean;
  recordTrace: boolean;
  recordVideo: boolean;
  recordHar?: boolean;
  grid?: GridConfig;
  selfHealing: boolean;
  defaultTimeoutMs: number;
  profile: Profile;
  variables: Record<string, unknown>;
  secretValues?: Set<string>;
  objects: Map<string, TestObject>;
  apiRequests: Map<string, ApiRequest>;
  checkpoints: Map<string, Checkpoint>;
  testCases?: Map<string, TestCase>;
  callStack?: Set<string>;
  healedSelectors: HealedSelectorRecord[];
  visualDiffs?: VisualDiffRecord[];
  services: Map<string, unknown>;
  emit: (event: EngineEvent) => void;
  log: (level: LogLevel, message: string) => void;
  captureScreenshot?: (filePath: string) => Promise<boolean>;
  finalizeCaseArtifacts?: (
    caseId: string,
    attempt: number,
  ) => Promise<{ tracePath?: string; videoPath?: string; harPath?: string }>;
  cleanupHooks: Array<() => Promise<void>>;
  signal?: AbortSignal;
  debugger?: DebugController;
}

export interface KeywordDefinition<TArgs = Record<string, unknown>> {
  name: string;
  category: KeywordCategory;
  description: string;
  argsSchema: z.ZodType<TArgs, z.ZodTypeDef, unknown>;
  execute: (ctx: ExecutionContext, args: TArgs) => Promise<KeywordResult | void>;
}

export interface StepRunResult {
  stepId: string;
  keyword: string;
  description?: string;
  status: RunStatus;
  durationMs: number;
  message?: string;
  error?: string;
  screenshotPath?: string;
}

export interface CaseRunResult {
  caseId: string;
  caseName: string;
  status: RunStatus;
  durationMs: number;
  attempts: number;
  steps: StepRunResult[];
  tracePath?: string;
  videoPath?: string;
  harPath?: string;
  healedSelectors?: HealedSelectorRecord[];
  visualDiffs?: VisualDiffRecord[];
}

export interface SuiteRunResult {
  suiteId: string;
  suiteName: string;
  projectName: string;
  browser: BrowserType;
  profile: string;
  status: RunStatus;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  cases: CaseRunResult[];
  healedSelectors?: HealedSelectorRecord[];
  visualDiffs?: VisualDiffRecord[];
}

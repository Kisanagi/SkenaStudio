import { z } from 'zod';

export const BrowserTypeSchema = z.enum(['chromium', 'firefox', 'webkit']);
export type BrowserType = z.infer<typeof BrowserTypeSchema>;

export const ProjectConfigSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  name: z.string().min(1),
  description: z.string().optional(),
  defaultProfile: z.string().min(1).default('default'),
  defaultBrowser: BrowserTypeSchema.default('chromium'),
  timeoutMs: z.number().int().positive().default(30000),
  retryCount: z.number().int().min(0).default(0),
  plugins: z.array(z.string()).optional(),
});
export type ProjectConfig = z.infer<typeof ProjectConfigSchema>;

export const SelectorTypeSchema = z.enum([
  'role',
  'testid',
  'id',
  'css',
  'xpath',
  'text',
  'label',
  'placeholder',
]);
export type SelectorType = z.infer<typeof SelectorTypeSchema>;

export const SelectorCandidateSchema = z.object({
  type: SelectorTypeSchema,
  value: z.string().min(1),
  score: z.number().min(0).max(1).default(0.5),
});
export type SelectorCandidate = z.infer<typeof SelectorCandidateSchema>;

export const TestObjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  selectors: z.array(SelectorCandidateSchema).min(1),
  frame: z.string().nullable().default(null),
});
export type TestObject = z.infer<typeof TestObjectSchema>;

export interface TestStep {
  id: string;
  keyword: string;
  args: Record<string, unknown>;
  description?: string;
  enabled: boolean;
  continueOnFailure: boolean;
  steps?: TestStep[];
  elseSteps?: TestStep[];
  catchSteps?: TestStep[];
  finallySteps?: TestStep[];
}

export interface TestStepInput {
  id: string;
  keyword: string;
  args?: Record<string, unknown>;
  description?: string;
  enabled?: boolean;
  continueOnFailure?: boolean;
  steps?: TestStepInput[];
  elseSteps?: TestStepInput[];
  catchSteps?: TestStepInput[];
  finallySteps?: TestStepInput[];
}

export const TestStepSchema: z.ZodType<TestStep, z.ZodTypeDef, TestStepInput> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    keyword: z.string().min(1),
    args: z.record(z.unknown()).default({}),
    description: z.string().optional(),
    enabled: z.boolean().default(true),
    continueOnFailure: z.boolean().default(false),
    steps: z.array(TestStepSchema).optional(),
    elseSteps: z.array(TestStepSchema).optional(),
    catchSteps: z.array(TestStepSchema).optional(),
    finallySteps: z.array(TestStepSchema).optional(),
  }),
);

export const TestCaseModeSchema = z.enum(['manual', 'script']);
export type TestCaseMode = z.infer<typeof TestCaseModeSchema>;

export const TestCaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  tags: z.array(z.string()).default([]),
  mode: TestCaseModeSchema.default('manual'),
  steps: z.array(TestStepSchema).default([]),
  script: z.string().optional(),
  scriptPath: z.string().optional(),
});
export type TestCase = z.infer<typeof TestCaseSchema>;

export const DataBindingSchema = z.object({
  testCase: z.string().min(1),
  dataFile: z.string().min(1),
  sheetName: z.string().optional(),
  mapping: z.record(z.string()).default({}),
});
export type DataBinding = z.infer<typeof DataBindingSchema>;

export const TestSuiteSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  testCases: z.array(z.string().min(1)).min(1),
  browser: BrowserTypeSchema.optional(),
  profile: z.string().min(1).optional(),
  retryCount: z.number().int().min(0).default(0),
  stopOnFailure: z.boolean().default(false),
  workers: z.number().int().min(1).default(1),
  dataBindings: z.array(DataBindingSchema).default([]),
});
export type TestSuite = z.infer<typeof TestSuiteSchema>;

export const TestSuiteCollectionEntrySchema = z.object({
  suiteRef: z.string().min(1),
  browser: BrowserTypeSchema.default('chromium'),
  profile: z.string().min(1).default('default'),
  enabled: z.boolean().default(true),
});
export type TestSuiteCollectionEntry = z.infer<typeof TestSuiteCollectionEntrySchema>;

export const TestSuiteCollectionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  executionMode: z.enum(['sequential', 'parallel']).default('sequential'),
  maxConcurrency: z.number().int().min(1).default(2),
  entries: z.array(TestSuiteCollectionEntrySchema).min(1),
});
export type TestSuiteCollection = z.infer<typeof TestSuiteCollectionSchema>;

export const HttpMethodSchema = z.enum([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
]);
export type HttpMethod = z.infer<typeof HttpMethodSchema>;

export const ApiAuthSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('none') }),
  z.object({ type: z.literal('bearer'), token: z.string() }),
  z.object({ type: z.literal('basic'), username: z.string(), password: z.string() }),
  z.object({
    type: z.literal('apiKey'),
    headerName: z.string().min(1).default('X-API-Key'),
    value: z.string(),
  }),
]);
export type ApiAuth = z.infer<typeof ApiAuthSchema>;

export const ApiRequestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  protocol: z.enum(['rest', 'soap']).default('rest'),
  method: HttpMethodSchema.default('GET'),
  url: z.string().min(1),
  headers: z.record(z.string()).default({}),
  auth: ApiAuthSchema.default({ type: 'none' }),
  body: z.string().optional(),
});
export type ApiRequest = z.infer<typeof ApiRequestSchema>;

export const CheckpointSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  expected: z.unknown(),
});
export type Checkpoint = z.infer<typeof CheckpointSchema>;

export const ProfileValueSchema = z.union([z.string(), z.number(), z.boolean()]);
export type ProfileValue = z.infer<typeof ProfileValueSchema>;

export const ProfileSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  variables: z.record(ProfileValueSchema).default({}),
});
export type Profile = z.infer<typeof ProfileSchema>;

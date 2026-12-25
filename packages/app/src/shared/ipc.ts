import { EngineEventSchema } from '@skena/core';
import {
  ApiRequestSchema,
  BrowserTypeSchema,
  ProjectConfigSchema,
  SelectorCandidateSchema,
  SelectorTypeSchema,
  TestCaseSchema,
  TestObjectSchema,
} from '@skena/schema';
import { z } from 'zod';
import { IpcChannels } from './channels.js';

export { IpcChannels };

export const AppInfoResponseSchema = z.object({
  name: z.string(),
  version: z.string(),
  electron: z.string(),
  node: z.string(),
  platform: z.string(),
});
export type AppInfoResponse = z.infer<typeof AppInfoResponseSchema>;

export const AiProviderSchema = z.enum(['ollama', 'openai', 'gemini', 'anthropic', 'custom']);
export type AiProvider = z.infer<typeof AiProviderSchema>;

export const GridProviderSchema = z.enum([
  'playwright-grid',
  'cdp',
  'browserstack',
  'saucelabs',
  'lambdatest',
]);
export type GridProvider = z.infer<typeof GridProviderSchema>;

export const NotificationChannelSchema = z.enum(['slack', 'teams', 'discord', 'email']);
export type NotificationChannelType = z.infer<typeof NotificationChannelSchema>;

export const TrackerProviderSchema = z.enum(['jira', 'testrail', 'xray', 'azure-devops']);
export type TrackerProviderType = z.infer<typeof TrackerProviderSchema>;

export const AppSettingsSchema = z.object({
  theme: z.enum(['dark', 'light']).default('dark'),
  language: z.enum(['id', 'en']).default('id'),
  browserExecutablePath: z.string().default(''),
  recentProjects: z.array(z.string()).default([]),
  trustedProjects: z.array(z.string()).default([]),
  selfHealingEnabled: z.boolean().default(true),
  telemetryEnabled: z.boolean().default(false),
  aiProvider: AiProviderSchema.default('ollama'),
  aiBaseUrl: z.string().default('http://127.0.0.1:11434/v1'),
  aiModel: z.string().default('qwen2.5-coder:7b'),
  // Phase 16.1 Cloud Browser Grid
  gridEnabled: z.boolean().default(false),
  gridProvider: GridProviderSchema.default('playwright-grid'),
  gridWsEndpoint: z.string().default(''),
  gridUsername: z.string().default(''),
  // Phase 16.3 Notifications
  notifyEnabled: z.boolean().default(false),
  notifyChannel: NotificationChannelSchema.default('slack'),
  notifyWebhookUrl: z.string().default(''),
  notifyOnlyOnFailure: z.boolean().default(false),
  notifyEmailFrom: z.string().default(''),
  notifyEmailTo: z.string().default(''),
  // Phase 16.2 Issue Trackers
  trackerEnabled: z.boolean().default(false),
  trackerProvider: TrackerProviderSchema.default('jira'),
  trackerBaseUrl: z.string().default(''),
  trackerUsername: z.string().default(''),
  trackerProjectKey: z.string().default(''),
  trackerTestRailRunId: z.string().default(''),
});
export type AppSettings = z.infer<typeof AppSettingsSchema>;

export const UpdateSettingsRequestSchema = AppSettingsSchema.partial();
export type UpdateSettingsRequest = z.infer<typeof UpdateSettingsRequestSchema>;

export const TreeNodeSchema: z.ZodType<TreeNode> = z.lazy(() =>
  z.object({
    name: z.string(),
    relPath: z.string(),
    kind: z.enum(['folder', 'file']),
    category: z.enum(['testCase', 'object', 'api', 'suite', 'profile', 'report', 'other']),
    children: z.array(TreeNodeSchema).optional(),
  }),
);
export interface TreeNode {
  name: string;
  relPath: string;
  kind: 'folder' | 'file';
  category: 'testCase' | 'object' | 'api' | 'suite' | 'profile' | 'report' | 'other';
  children?: TreeNode[];
}

export const CreateProjectRequestSchema = z.object({
  projectDir: z.string().min(1),
  name: z.string().min(1),
});
export type CreateProjectRequest = z.infer<typeof CreateProjectRequestSchema>;

export const OpenProjectRequestSchema = z.object({
  projectDir: z.string().min(1),
});
export type OpenProjectRequest = z.infer<typeof OpenProjectRequestSchema>;

export const KeywordMetaSchema = z.object({
  name: z.string(),
  category: z.string(),
  description: z.string(),
  argNames: z.array(z.string()),
});
export type KeywordMeta = z.infer<typeof KeywordMetaSchema>;

export const ProjectSummarySchema = z.object({
  rootDir: z.string(),
  config: ProjectConfigSchema,
  tree: z.array(TreeNodeSchema),
  profiles: z.array(z.string()),
  profileVariables: z.record(z.array(z.string())).default({}),
  testSuites: z.array(z.string()),
  testSuiteCollections: z.array(z.string()).default([]),
  testCases: z.array(z.string()),
  objectIds: z.array(z.string()),
  apiRequestIds: z.array(z.string()).default([]),
  checkpointIds: z.array(z.string()).default([]),
  dataFiles: z.array(z.string()).default([]),
  customKeywords: z.array(KeywordMetaSchema).default([]),
});
export type ProjectSummary = z.infer<typeof ProjectSummarySchema>;

export const OpenProjectResponseSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), project: ProjectSummarySchema }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type OpenProjectResponse = z.infer<typeof OpenProjectResponseSchema>;

export const ReadFileRequestSchema = z.object({
  projectDir: z.string().min(1),
  relPath: z.string().min(1),
});
export type ReadFileRequest = z.infer<typeof ReadFileRequestSchema>;

export const WriteFileRequestSchema = z.object({
  projectDir: z.string().min(1),
  relPath: z.string().min(1),
  content: z.string(),
});
export type WriteFileRequest = z.infer<typeof WriteFileRequestSchema>;

export const CreateItemRequestSchema = z.object({
  projectDir: z.string().min(1),
  kind: z.enum([
    'testCase',
    'object',
    'api',
    'suite',
    'collection',
    'profile',
    'keyword',
    'listener',
    'dataFile',
  ]),
  name: z.string().min(1),
});
export type CreateItemRequest = z.infer<typeof CreateItemRequestSchema>;

export const RenameFileRequestSchema = z.object({
  projectDir: z.string().min(1),
  relPath: z.string().min(1),
  newName: z.string().min(1),
});
export type RenameFileRequest = z.infer<typeof RenameFileRequestSchema>;

export const CreateFolderRequestSchema = z.object({
  projectDir: z.string().min(1),
  parentRelPath: z.string().min(1),
  folderName: z.string().min(1),
});
export type CreateFolderRequest = z.infer<typeof CreateFolderRequestSchema>;

export const SearchProjectRequestSchema = z.object({
  projectDir: z.string().min(1),
  query: z.string().min(1),
});
export type SearchProjectRequest = z.infer<typeof SearchProjectRequestSchema>;

export const SearchMatchSchema = z.object({
  relPath: z.string(),
  line: z.number().int().min(1),
  preview: z.string(),
});
export type SearchMatch = z.infer<typeof SearchMatchSchema>;

export const ReadTestDataRequestSchema = z.object({
  projectDir: z.string().min(1),
  relPath: z.string().min(1),
  sheetName: z.string().optional(),
});
export type ReadTestDataRequest = z.infer<typeof ReadTestDataRequestSchema>;

export const TestDataPreviewResponseSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    columns: z.array(z.string()),
    rows: z.array(z.record(z.unknown())),
    totalRows: z.number().int().min(0),
  }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type TestDataPreviewResponse = z.infer<typeof TestDataPreviewResponseSchema>;

export const StartRunRequestSchema = z.object({
  projectDir: z.string().min(1),
  suiteRef: z.string().min(1),
  targetType: z.enum(['suite', 'case']).default('suite'),
  browser: BrowserTypeSchema,
  profile: z.string().min(1),
  headed: z.boolean().default(false),
  fromStepId: z.string().optional(),
  stepIds: z.array(z.string()).optional(),
  debug: z.boolean().default(false),
  breakpoints: z.array(z.string()).optional(),
  startPaused: z.boolean().default(false),
});
export type StartRunRequest = z.infer<typeof StartRunRequestSchema>;

export const DebugCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pause') }),
  z.object({ type: z.literal('resume') }),
  z.object({ type: z.literal('stepOver') }),
  z.object({ type: z.literal('setBreakpoints'), stepIds: z.array(z.string()) }),
]);
export type DebugCommand = z.infer<typeof DebugCommandSchema>;

export const ValidationIssueSchema = z.object({
  severity: z.enum(['error', 'warning']),
  file: z.string(),
  stepId: z.string().optional(),
  field: z.string().optional(),
  message: z.string(),
});
export type ValidationIssueDto = z.infer<typeof ValidationIssueSchema>;

export const ValidateProjectRequestSchema = z.object({
  projectDir: z.string().min(1),
  profileName: z.string().optional(),
});
export type ValidateProjectRequest = z.infer<typeof ValidateProjectRequestSchema>;

export const RunnerExitPayloadSchema = z.object({
  code: z.number().nullable(),
  reportDir: z.string(),
  htmlReportPath: z.string().nullable(),
});
export type RunnerExitPayload = z.infer<typeof RunnerExitPayloadSchema>;

export const ReportEntrySchema = z.object({
  name: z.string(),
  relPath: z.string(),
  htmlPath: z.string(),
});
export type ReportEntry = z.infer<typeof ReportEntrySchema>;

export const SimpleResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), data: z.string().optional() }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type SimpleResult = z.infer<typeof SimpleResultSchema>;

export const RecordedStepSchema = z.object({
  id: z.string(),
  keyword: z.string(),
  args: z.record(z.unknown()),
  description: z.string(),
  objectCandidate: z
    .object({
      suggestedId: z.string(),
      name: z.string(),
      selectors: z.array(SelectorCandidateSchema).min(1),
      frame: z.string().nullable(),
    })
    .optional(),
});
export type RecordedStep = z.infer<typeof RecordedStepSchema>;

export const SpiedElementSchema = z.object({
  suggestedId: z.string(),
  name: z.string(),
  tag: z.string(),
  selectors: z.array(SelectorCandidateSchema).min(1),
  frame: z.string().nullable(),
});
export type SpiedElement = z.infer<typeof SpiedElementSchema>;

export const RecorderEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('status'),
    mode: z.enum(['record', 'spy', 'paused']),
    url: z.string().optional(),
  }),
  z.object({ type: z.literal('step'), step: RecordedStepSchema }),
  z.object({ type: z.literal('spy'), element: SpiedElementSchema }),
  z.object({ type: z.literal('error'), message: z.string() }),
  z.object({ type: z.literal('closed') }),
]);
export type RecorderEvent = z.infer<typeof RecorderEventSchema>;

export const StartRecorderRequestSchema = z.object({
  url: z.string().url(),
  browser: BrowserTypeSchema.default('chromium'),
  mode: z.enum(['record', 'spy']).default('record'),
});
export type StartRecorderRequest = z.infer<typeof StartRecorderRequestSchema>;

export const RecorderCommandSchema = z.enum(['pause', 'resume', 'mode:spy', 'mode:record', 'stop']);
export type RecorderCommand = z.infer<typeof RecorderCommandSchema>;

export const SaveRecordingRequestSchema = z.object({
  projectDir: z.string().min(1),
  caseName: z.string().min(1),
  steps: z.array(RecordedStepSchema).min(1),
});
export type SaveRecordingRequest = z.infer<typeof SaveRecordingRequestSchema>;

export const SaveSpiedObjectRequestSchema = z.object({
  projectDir: z.string().min(1),
  object: TestObjectSchema,
  mergeExisting: z.boolean().optional(),
});
export type SaveSpiedObjectRequest = z.infer<typeof SaveSpiedObjectRequestSchema>;

export const SendApiRequestSchema = z.object({
  projectDir: z.string().min(1),
  profileName: z.string().optional(),
  request: ApiRequestSchema,
});
export type SendApiRequest = z.infer<typeof SendApiRequestSchema>;

export const ApiResponseResultSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    status: z.number(),
    statusText: z.string(),
    headers: z.record(z.string()),
    body: z.string(),
    durationMs: z.number(),
  }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type ApiResponseResult = z.infer<typeof ApiResponseResultSchema>;

export const GitFileStatusSchema = z.object({
  path: z.string(),
  indexStatus: z.string(),
  worktreeStatus: z.string(),
});
export type GitFileStatus = z.infer<typeof GitFileStatusSchema>;

export const GitStatusResponseSchema = z.object({
  isRepo: z.boolean(),
  branch: z.string(),
  files: z.array(GitFileStatusSchema),
});
export type GitStatusResponse = z.infer<typeof GitStatusResponseSchema>;

export const GitPathsRequestSchema = z.object({
  projectDir: z.string().min(1),
  paths: z.array(z.string().min(1)).min(1),
});
export type GitPathsRequest = z.infer<typeof GitPathsRequestSchema>;

export const GitCommitRequestSchema = z.object({
  projectDir: z.string().min(1),
  message: z.string().min(1),
});
export type GitCommitRequest = z.infer<typeof GitCommitRequestSchema>;

export const GitDiffRequestSchema = z.object({
  projectDir: z.string().min(1),
  filePath: z.string().optional(),
});
export type GitDiffRequest = z.infer<typeof GitDiffRequestSchema>;

export const SetApiKeyRequestSchema = z.object({
  provider: AiProviderSchema,
  apiKey: z.string().min(1),
});
export type SetApiKeyRequest = z.infer<typeof SetApiKeyRequestSchema>;

export const GenerateTestCaseRequestSchema = z.object({
  projectDir: z.string().min(1),
  caseName: z.string().min(1),
  prompt: z.string().min(3),
});
export type GenerateTestCaseRequest = z.infer<typeof GenerateTestCaseRequestSchema>;

export const GenerateTestCaseResponseSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), testCase: TestCaseSchema }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type GenerateTestCaseResponse = z.infer<typeof GenerateTestCaseResponseSchema>;

export const ApplyHealingRequestSchema = z.object({
  projectDir: z.string().min(1),
  objectId: z.string().min(1),
  healedType: SelectorTypeSchema,
  healedValue: z.string().min(1),
});
export type ApplyHealingRequest = z.infer<typeof ApplyHealingRequestSchema>;

export const MobileDeviceSchema = z.object({
  id: z.string(),
  platform: z.enum(['Android', 'iOS']),
  state: z.string(),
  model: z.string().optional(),
  isEmulator: z.boolean(),
});

export const MobileEnvStatusSchema = z.object({
  adbAvailable: z.boolean(),
  appiumReady: z.boolean(),
  appiumMessage: z.string(),
  devices: z.array(MobileDeviceSchema),
});
export type MobileEnvStatus = z.infer<typeof MobileEnvStatusSchema>;

export const MobileInspectRequestSchema = z.object({
  serverUrl: z.string().url().default('http://127.0.0.1:4723'),
  platformName: z.enum(['Android', 'iOS']).default('Android'),
  deviceName: z.string().min(1),
  app: z.string().optional(),
  appPackage: z.string().optional(),
  appActivity: z.string().optional(),
  bundleId: z.string().optional(),
  udid: z.string().optional(),
  platformVersion: z.string().optional(),
});
export type MobileInspectRequest = z.infer<typeof MobileInspectRequestSchema>;

export const MobileUiElementSchema = z.object({
  id: z.string(),
  tag: z.string(),
  text: z.string(),
  contentDesc: z.string(),
  resourceId: z.string(),
  bounds: z.string(),
  xpath: z.string(),
  selectors: z.array(SelectorCandidateSchema),
});
export type MobileUiElementInfo = z.infer<typeof MobileUiElementSchema>;

export const MobileInspectResponseSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    screenshotBase64: z.string(),
    elements: z.array(MobileUiElementSchema),
  }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type MobileInspectResponse = z.infer<typeof MobileInspectResponseSchema>;

export const DesktopInspectRequestSchema = z.object({
  appPath: z.string().optional(),
  windowTitleContains: z.string().optional(),
  record: z.boolean().default(false),
});
export type DesktopInspectRequest = z.infer<typeof DesktopInspectRequestSchema>;

export const DesktopUiNodeSchema = z.object({
  name: z.string(),
  automationId: z.string(),
  controlType: z.string(),
  className: z.string(),
  pid: z.number(),
  isEnabled: z.boolean(),
  bounds: z
    .object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
    .nullable(),
});
export type DesktopUiNodeInfo = z.infer<typeof DesktopUiNodeSchema>;

export const DesktopInspectResponseSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    window: DesktopUiNodeSchema,
    nodes: z.array(DesktopUiNodeSchema),
  }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type DesktopInspectResponse = z.infer<typeof DesktopInspectResponseSchema>;

export const BrowserInstallStatusSchema = z.object({
  browsersDir: z.string(),
  chromiumInstalled: z.boolean(),
  firefoxInstalled: z.boolean(),
  webkitInstalled: z.boolean(),
});
export type BrowserInstallStatus = z.infer<typeof BrowserInstallStatusSchema>;

export const UpdateCheckResultSchema = z.object({
  status: z.enum(['dev-skipped', 'available', 'not-available', 'error']),
  version: z.string().optional(),
  message: z.string(),
});
export type UpdateCheckResult = z.infer<typeof UpdateCheckResultSchema>;

export const IntegrationSecretNameSchema = z.enum([
  'grid_access_key',
  'notify_api_key',
  'tracker_token',
]);
export type IntegrationSecretName = z.infer<typeof IntegrationSecretNameSchema>;

export const SetIntegrationSecretRequestSchema = z.object({
  name: IntegrationSecretNameSchema,
  value: z.string().min(1),
});
export type SetIntegrationSecretRequest = z.infer<typeof SetIntegrationSecretRequestSchema>;

export const PublishTrackerRequestSchema = z.object({
  projectDir: z.string().min(1),
  reportRelPath: z.string().optional(),
});
export type PublishTrackerRequest = z.infer<typeof PublishTrackerRequestSchema>;

export const AnalyticsSummarySchema = z.object({
  totalRuns: z.number(),
  totalCaseExecutions: z.number(),
  overallPassRate: z.number(),
  averageRunDurationMs: z.number(),
  recentTrend: z.array(
    z.object({
      runId: z.string(),
      suiteName: z.string(),
      startedAt: z.string(),
      status: z.string(),
      passed: z.number(),
      failed: z.number(),
      total: z.number(),
      passRate: z.number(),
      durationMs: z.number(),
    }),
  ),
  flakyCases: z.array(
    z.object({
      caseName: z.string(),
      runs: z.number(),
      passes: z.number(),
      fails: z.number(),
      flips: z.number(),
      flakinessScore: z.number(),
      lastStatus: z.string(),
    }),
  ),
  slowestCases: z.array(
    z.object({
      caseName: z.string(),
      runs: z.number(),
      avgDurationMs: z.number(),
      maxDurationMs: z.number(),
    }),
  ),
});
export type AnalyticsSummaryDto = z.infer<typeof AnalyticsSummarySchema>;

export const PluginCatalogItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(['official', 'community']),
  description: z.string(),
  keywordsCount: z.number(),
  builtIn: z.boolean(),
});
export type PluginCatalogItemDto = z.infer<typeof PluginCatalogItemSchema>;

export const UpdateProjectPluginsRequestSchema = z.object({
  projectDir: z.string().min(1),
  plugins: z.array(z.string()),
});
export type UpdateProjectPluginsRequest = z.infer<typeof UpdateProjectPluginsRequestSchema>;

export const CreateStarterPluginRequestSchema = z.object({
  projectDir: z.string().min(1),
  name: z.string().min(1),
});
export type CreateStarterPluginRequest = z.infer<typeof CreateStarterPluginRequestSchema>;

export const MenuActionSchema = z.enum([
  'file:openProject',
  'file:newTestCase',
  'file:newObject',
  'file:newApi',
  'file:newSuite',
  'file:newCollection',
  'file:newDataFile',
  'file:newProfile',
  'file:newKeyword',
  'file:newListener',
  'file:save',
  'file:saveAll',
  'file:closeTab',
  'file:refresh',
  'file:settings',
  'edit:find',
  'edit:undo',
  'edit:redo',
  'run:start',
  'run:startCase',
  'run:debugCase',
  'run:debugPause',
  'run:debugResume',
  'run:debugStepOver',
  'run:stop',
  'tools:recorder',
  'tools:spy',
  'tools:ai',
  'tools:mobile',
  'tools:desktop',
  'tools:analytics',
  'tools:plugins',
  'tools:git',
]);
export type MenuAction = z.infer<typeof MenuActionSchema>;

export { EngineEventSchema };

export interface SkenaBridge {
  getAppInfo: () => Promise<AppInfoResponse>;
  getSettings: () => Promise<AppSettings>;
  updateSettings: (patch: UpdateSettingsRequest) => Promise<AppSettings>;
  pickDirectory: () => Promise<string | null>;
  createProject: (req: CreateProjectRequest) => Promise<OpenProjectResponse>;
  openProject: (req: OpenProjectRequest) => Promise<OpenProjectResponse>;
  readFile: (req: ReadFileRequest) => Promise<SimpleResult>;
  writeFile: (req: WriteFileRequest) => Promise<SimpleResult>;
  createItem: (req: CreateItemRequest) => Promise<SimpleResult>;
  deleteFile: (req: ReadFileRequest) => Promise<SimpleResult>;
  renameFile: (req: RenameFileRequest) => Promise<SimpleResult>;
  duplicateFile: (req: ReadFileRequest) => Promise<SimpleResult>;
  createFolder: (req: CreateFolderRequest) => Promise<SimpleResult>;
  searchProject: (req: SearchProjectRequest) => Promise<SearchMatch[]>;
  findUsages: (req: SearchProjectRequest) => Promise<SearchMatch[]>;
  readTestData: (req: ReadTestDataRequest) => Promise<TestDataPreviewResponse>;
  listReports: (projectDir: string) => Promise<ReportEntry[]>;
  readReportHtml: (req: ReadFileRequest) => Promise<SimpleResult>;
  openReportExternal: (req: ReadFileRequest) => Promise<SimpleResult>;
  validateProject: (req: ValidateProjectRequest) => Promise<ValidationIssueDto[]>;
  getProjectAnalytics: (projectDir: string) => Promise<AnalyticsSummaryDto>;
  listPluginCatalog: () => Promise<PluginCatalogItemDto[]>;
  updateProjectPlugins: (req: UpdateProjectPluginsRequest) => Promise<SimpleResult>;
  createStarterPlugin: (req: CreateStarterPluginRequest) => Promise<SimpleResult>;
  setIntegrationSecret: (req: SetIntegrationSecretRequest) => Promise<SimpleResult>;
  hasIntegrationSecret: (name: IntegrationSecretName) => Promise<boolean>;
  clearIntegrationSecret: (name: IntegrationSecretName) => Promise<SimpleResult>;
  testNotification: () => Promise<SimpleResult>;
  publishToTracker: (req: PublishTrackerRequest) => Promise<SimpleResult>;
  listKeywords: () => Promise<KeywordMeta[]>;
  startRun: (req: StartRunRequest) => Promise<SimpleResult>;
  stopRun: () => Promise<SimpleResult>;
  sendDebugCommand: (cmd: DebugCommand) => Promise<SimpleResult>;
  startRecorder: (req: StartRecorderRequest) => Promise<SimpleResult>;
  sendRecorderCommand: (cmd: RecorderCommand) => Promise<SimpleResult>;
  saveRecording: (req: SaveRecordingRequest) => Promise<SimpleResult>;
  saveSpiedObject: (req: SaveSpiedObjectRequest) => Promise<SimpleResult>;
  sendApiRequest: (req: SendApiRequest) => Promise<ApiResponseResult>;
  gitStatus: (projectDir: string) => Promise<GitStatusResponse>;
  gitInit: (projectDir: string) => Promise<SimpleResult>;
  gitStage: (req: GitPathsRequest) => Promise<SimpleResult>;
  gitUnstage: (req: GitPathsRequest) => Promise<SimpleResult>;
  gitCommit: (req: GitCommitRequest) => Promise<SimpleResult>;
  gitDiff: (req: GitDiffRequest) => Promise<SimpleResult>;
  setAiApiKey: (req: SetApiKeyRequest) => Promise<SimpleResult>;
  hasAiApiKey: (provider: AiProvider) => Promise<boolean>;
  clearAiApiKey: (provider: AiProvider) => Promise<SimpleResult>;
  listOllamaModels: (
    baseUrl: string,
  ) => Promise<{ ok: true; models: string[] } | { ok: false; error: string }>;
  generateTestCase: (req: GenerateTestCaseRequest) => Promise<GenerateTestCaseResponse>;
  applyHealingSuggestion: (req: ApplyHealingRequest) => Promise<SimpleResult>;
  getMobileEnvStatus: (serverUrl?: string) => Promise<MobileEnvStatus>;
  inspectMobileApp: (req: MobileInspectRequest) => Promise<MobileInspectResponse>;
  inspectDesktopApp: (req: DesktopInspectRequest) => Promise<DesktopInspectResponse>;
  stopDesktopSession: () => Promise<SimpleResult>;
  getBrowserStatus: () => Promise<BrowserInstallStatus>;
  installBrowser: (browser: z.infer<typeof BrowserTypeSchema>) => Promise<SimpleResult>;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  onRunnerEvent: (cb: (event: z.infer<typeof EngineEventSchema>) => void) => () => void;
  onRunnerExit: (cb: (payload: RunnerExitPayload) => void) => () => void;
  onProjectChanged: (cb: () => void) => () => void;
  onRecorderEvent: (cb: (event: RecorderEvent) => void) => () => void;
  onDesktopRecordEvent: (cb: (node: DesktopUiNodeInfo) => void) => () => void;
  onBrowserProgress: (cb: (line: string) => void) => () => void;
  onMenuAction: (cb: (action: MenuAction) => void) => () => void;
}

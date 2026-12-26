import {
  analyzeProjectReports,
  BUILTIN_PLUGIN_CATALOG,
  controlFlowKeywordMetadata,
  discoverCustomKeywordMetadata,
  loadProject,
  validateProjectStatic,
} from '@skena/core';
import { executeApiRequest } from '@skena/plugin-api';
import { apiKeywordMetadata } from '@skena/plugin-api/metadata';
import { dbKeywordMetadata } from '@skena/plugin-db/metadata';
import {
  createDesktopAgent,
  type DesktopAgentBridge,
  type DesktopUiNode,
} from '@skena/plugin-desktop';
import { desktopKeywordMetadata } from '@skena/plugin-desktop/metadata';
import {
  AppiumClient,
  getMobileEnvironmentStatus,
  parseMobilePageSource,
} from '@skena/plugin-mobile';
import { mobileKeywordMetadata } from '@skena/plugin-mobile/metadata';
import { webKeywordMetadata } from '@skena/plugin-web/metadata';
import { BrowserTypeSchema } from '@skena/schema';
import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import {
  AiProviderSchema,
  AnalyticsSummarySchema,
  ApiResponseResultSchema,
  AppInfoResponseSchema,
  ApplyHealingRequestSchema,
  BrowserInstallStatusSchema,
  CreateFolderRequestSchema,
  CreateItemRequestSchema,
  CreateProjectRequestSchema,
  CreateStarterPluginRequestSchema,
  DebugCommandSchema,
  DesktopInspectRequestSchema,
  DesktopInspectResponseSchema,
  GenerateTestCaseRequestSchema,
  GenerateTestCaseResponseSchema,
  GitCommitRequestSchema,
  GitDiffRequestSchema,
  GitPathsRequestSchema,
  GitStatusResponseSchema,
  IntegrationSecretNameSchema,
  IpcChannels,
  KeywordMetaSchema,
  MobileEnvStatusSchema,
  MobileInspectRequestSchema,
  MobileInspectResponseSchema,
  OpenProjectRequestSchema,
  OpenProjectResponseSchema,
  PluginCatalogItemSchema,
  PublishTrackerRequestSchema,
  ReadFileRequestSchema,
  ReadTestDataRequestSchema,
  RecorderCommandSchema,
  RenameFileRequestSchema,
  SaveRecordingRequestSchema,
  SaveSpiedObjectRequestSchema,
  SearchMatchSchema,
  SearchProjectRequestSchema,
  SendApiRequestSchema,
  SetApiKeyRequestSchema,
  SetIntegrationSecretRequestSchema,
  SimpleResultSchema,
  StartRecorderRequestSchema,
  StartRunRequestSchema,
  TestDataPreviewResponseSchema,
  UpdateCheckResultSchema,
  UpdateProjectPluginsRequestSchema,
  UpdateSettingsRequestSchema,
  ValidateProjectRequestSchema,
  ValidationIssueSchema,
  WriteFileRequestSchema,
  type KeywordMeta,
} from '../shared/ipc.js';
import { generateTestCaseWithLlm, listOllamaModels } from './ai-service.js';
import { getBrowserInstallStatus, installPlaywrightBrowser } from './browser-installer.js';
import { getGitStatus, gitCommit, gitDiff, gitInit, gitStage, gitUnstage } from './git-service.js';
import {
  createStarterProjectPlugin,
  publishReportToTracker,
  sendPostRunNotificationIfEnabled,
  sendTestNotification,
  updateProjectPluginList,
} from './integrations-service.js';
import { checkForAppUpdates } from './updater.js';
import { deleteSecret, getSecret, hasSecret, setSecret } from './secrets.js';
import {
  applyHealedSelector,
  createNewProject,
  createProjectFolder,
  createProjectItem,
  deleteProjectFile,
  duplicateProjectFile,
  findProjectUsages,
  listProjectReports,
  openExistingProject,
  ProjectWatcher,
  readProjectFile,
  readProjectReportHtml,
  readProjectTestData,
  renameProjectFile,
  resolveProjectReportPath,
  saveRecordedArtifacts,
  saveSpiedTestObject,
  searchProjectFiles,
  writeProjectFile,
} from './project-service.js';
import { RecorderProcessService } from './recorder-service.js';
import { RunnerService } from './runner-service.js';
import { isTrustedIpcSenderFrame } from './security-utils.js';
import {
  addRecentProject,
  isProjectTrusted,
  loadSettings,
  saveSettings,
  setProjectTrust,
} from './settings.js';

function getKeywordMetadata(): KeywordMeta[] {
  return [
    ...controlFlowKeywordMetadata,
    ...webKeywordMetadata,
    ...apiKeywordMetadata,
    ...dbKeywordMetadata,
    ...mobileKeywordMetadata,
    ...desktopKeywordMetadata,
  ].map((kw) => KeywordMetaSchema.parse(kw));
}

export function getTitleBarOverlay(theme: 'dark' | 'light'): {
  color: string;
  symbolColor: string;
  height: number;
} {
  return theme === 'light'
    ? { color: '#ffffff', symbolColor: '#111827', height: 43 }
    : { color: '#161922', symbolColor: '#e5e7eb', height: 43 };
}

export function registerIpcHandlers(getMainWindow: () => BrowserWindow | null): {
  cleanup: () => void;
} {
  const watcher = new ProjectWatcher();
  const runner = new RunnerService();
  const recorder = new RecorderProcessService();
  let desktopClient: DesktopAgentBridge | null = null;
  let activeProjectDir: string | null = null;

  const allowedDevOrigin = process.env['ELECTRON_RENDERER_URL']
    ? new URL(process.env['ELECTRON_RENDERER_URL']).origin
    : null;

  const assertTrustedSender = (ev: IpcMainInvokeEvent): void => {
    if (!isTrustedIpcSenderFrame(ev.senderFrame, allowedDevOrigin)) {
      throw new Error(`Untrusted IPC sender frame: ${ev.senderFrame?.url ?? 'unknown'}`);
    }
  };

  const handleSecure = (
    channel: string,
    listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown,
  ): void => {
    ipcMain.handle(channel, (ev, ...args) => {
      assertTrustedSender(ev);
      return listener(ev, ...args);
    });
  };

  const assertProjectTrusted = async (projectDir: string): Promise<void> => {
    if (!(await isProjectTrusted(projectDir))) {
      throw new Error(
        'Mode Terbatas (Workspace Untrusted): Klik tombol "Trust Project" di banner atas sebelum mengeksekusi test, plugin, API request, atau Git commit.',
      );
    }
  };

  const assertActiveProjectTrusted = async (projectDir?: string | null): Promise<void> => {
    const dir = projectDir || activeProjectDir;
    if (!dir) {
      throw new Error('Buka proyek terlebih dahulu dan aktifkan Trust Project.');
    }
    await assertProjectTrusted(dir);
  };

  const notifyProjectChanged = () => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IpcChannels.EVENT_PROJECT_CHANGED);
    }
  };

  handleSecure(IpcChannels.APP_GET_INFO, () => {
    return AppInfoResponseSchema.parse({
      name: app.getName(),
      version: app.getVersion(),
      electron: process.versions.electron,
      node: process.versions.node,
      platform: process.platform,
    });
  });

  handleSecure(IpcChannels.SETTINGS_GET, async () => loadSettings());

  handleSecure(IpcChannels.SETTINGS_UPDATE, async (_ev, raw: unknown) => {
    const patch = UpdateSettingsRequestSchema.parse(raw);
    const updated = await saveSettings(patch);
    const win = getMainWindow();
    if (process.platform !== 'darwin' && win && !win.isDestroyed()) {
      win.setTitleBarOverlay(getTitleBarOverlay(updated.theme));
    }
    return updated;
  });

  handleSecure(IpcChannels.DIALOG_PICK_DIRECTORY, async () => {
    const win = getMainWindow();
    const res = win
      ? await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    if (win && !win.isDestroyed()) {
      win.focus();
    }
    return res.canceled ? null : (res.filePaths[0] ?? null);
  });

  handleSecure(IpcChannels.PROJECT_CREATE, async (_ev, raw: unknown) => {
    try {
      const req = CreateProjectRequestSchema.parse(raw);
      const project = await createNewProject(req.projectDir, req.name);
      activeProjectDir = project.rootDir;
      await setProjectTrust(project.rootDir, true);
      await addRecentProject(project.rootDir);
      watcher.watch(project.rootDir, notifyProjectChanged);
      return OpenProjectResponseSchema.parse({ ok: true, project });
    } catch (err) {
      return OpenProjectResponseSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_OPEN, async (_ev, raw: unknown) => {
    try {
      const req = OpenProjectRequestSchema.parse(raw);
      const project = await openExistingProject(req.projectDir);
      activeProjectDir = project.rootDir;
      await addRecentProject(project.rootDir);
      watcher.watch(project.rootDir, notifyProjectChanged);
      return OpenProjectResponseSchema.parse({ ok: true, project });
    } catch (err) {
      return OpenProjectResponseSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_READ_FILE, async (_ev, raw: unknown) => {
    try {
      const req = ReadFileRequestSchema.parse(raw);
      const data = await readProjectFile(req.projectDir, req.relPath);
      return SimpleResultSchema.parse({ ok: true, data });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_WRITE_FILE, async (_ev, raw: unknown) => {
    try {
      const req = WriteFileRequestSchema.parse(raw);
      await writeProjectFile(req.projectDir, req.relPath, req.content);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_CREATE_ITEM, async (_ev, raw: unknown) => {
    try {
      const req = CreateItemRequestSchema.parse(raw);
      const relPath = await createProjectItem(req);
      return SimpleResultSchema.parse({ ok: true, data: relPath });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_DELETE_FILE, async (_ev, raw: unknown) => {
    try {
      const req = ReadFileRequestSchema.parse(raw);
      await deleteProjectFile(req.projectDir, req.relPath);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_RENAME_FILE, async (_ev, raw: unknown) => {
    try {
      const req = RenameFileRequestSchema.parse(raw);
      const nextRelPath = await renameProjectFile(req.projectDir, req.relPath, req.newName);
      return SimpleResultSchema.parse({ ok: true, data: nextRelPath });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_DUPLICATE_FILE, async (_ev, raw: unknown) => {
    try {
      const req = ReadFileRequestSchema.parse(raw);
      const copyRelPath = await duplicateProjectFile(req.projectDir, req.relPath);
      return SimpleResultSchema.parse({ ok: true, data: copyRelPath });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_CREATE_FOLDER, async (_ev, raw: unknown) => {
    try {
      const req = CreateFolderRequestSchema.parse(raw);
      const created = await createProjectFolder(req.projectDir, req.parentRelPath, req.folderName);
      return SimpleResultSchema.parse({ ok: true, data: created });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_SEARCH, async (_ev, raw: unknown) => {
    try {
      const req = SearchProjectRequestSchema.parse(raw);
      const matches = await searchProjectFiles(req.projectDir, req.query);
      return matches.map((m) => SearchMatchSchema.parse(m));
    } catch {
      return [];
    }
  });

  handleSecure(IpcChannels.PROJECT_FIND_USAGES, async (_ev, raw: unknown) => {
    try {
      const req = SearchProjectRequestSchema.parse(raw);
      const matches = await findProjectUsages(req.projectDir, req.query);
      return matches.map((m) => SearchMatchSchema.parse(m));
    } catch {
      return [];
    }
  });

  handleSecure(IpcChannels.PROJECT_READ_TEST_DATA, async (_ev, raw: unknown) => {
    try {
      const req = ReadTestDataRequestSchema.parse(raw);
      const preview = await readProjectTestData(req.projectDir, req.relPath, req.sheetName);
      return TestDataPreviewResponseSchema.parse({ ok: true, ...preview });
    } catch (err) {
      return TestDataPreviewResponseSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_LIST_REPORTS, async (_ev, projectDir: unknown) => {
    if (typeof projectDir !== 'string' || !projectDir) return [];
    try {
      return await listProjectReports(projectDir);
    } catch {
      return [];
    }
  });

  handleSecure(IpcChannels.PROJECT_READ_REPORT_HTML, async (_ev, raw: unknown) => {
    try {
      const req = ReadFileRequestSchema.parse(raw);
      const data = await readProjectReportHtml(req.projectDir, req.relPath);
      return SimpleResultSchema.parse({ ok: true, data });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_OPEN_REPORT_EXTERNAL, async (_ev, raw: unknown) => {
    try {
      const req = ReadFileRequestSchema.parse(raw);
      const fullPath = resolveProjectReportPath(req.projectDir, req.relPath);
      const errMsg = await shell.openPath(fullPath);
      if (errMsg) throw new Error(errMsg);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PROJECT_VALIDATE, async (_ev, raw: unknown) => {
    try {
      const req = ValidateProjectRequestSchema.parse(raw);
      const project = await loadProject(req.projectDir);
      const customKws = await discoverCustomKeywordMetadata(req.projectDir);
      const knownKeywords = [
        ...getKeywordMetadata().map((k) => k.name),
        ...customKws.map((k) => k.name),
      ];
      const issues = validateProjectStatic(project, knownKeywords, req.profileName);
      return issues.map((i) => ValidationIssueSchema.parse(i));
    } catch (err) {
      return [
        ValidationIssueSchema.parse({
          severity: 'error',
          file: 'project.json',
          message: err instanceof Error ? err.message : String(err),
        }),
      ];
    }
  });

  handleSecure(IpcChannels.PROJECT_GET_ANALYTICS, async (_ev, projectDir: unknown) => {
    const empty = {
      totalRuns: 0,
      totalCaseExecutions: 0,
      overallPassRate: 0,
      averageRunDurationMs: 0,
      recentTrend: [],
      flakyCases: [],
      slowestCases: [],
    };
    if (typeof projectDir !== 'string' || !projectDir) {
      return AnalyticsSummarySchema.parse(empty);
    }
    try {
      return AnalyticsSummarySchema.parse(await analyzeProjectReports(projectDir));
    } catch {
      return AnalyticsSummarySchema.parse(empty);
    }
  });

  handleSecure(IpcChannels.PLUGINS_LIST_CATALOG, () => {
    return BUILTIN_PLUGIN_CATALOG.map((p) => PluginCatalogItemSchema.parse(p));
  });

  handleSecure(IpcChannels.PLUGINS_UPDATE_PROJECT, async (_ev, raw: unknown) => {
    try {
      const req = UpdateProjectPluginsRequestSchema.parse(raw);
      await assertProjectTrusted(req.projectDir);
      await updateProjectPluginList(req.projectDir, req.plugins);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.PLUGINS_CREATE_STARTER, async (_ev, raw: unknown) => {
    try {
      const req = CreateStarterPluginRequestSchema.parse(raw);
      await assertProjectTrusted(req.projectDir);
      const relPath = await createStarterProjectPlugin(req.projectDir, req.name);
      return SimpleResultSchema.parse({ ok: true, data: relPath });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.INTEGRATIONS_SET_SECRET, async (_ev, raw: unknown) => {
    try {
      const req = SetIntegrationSecretRequestSchema.parse(raw);
      await setSecret(`integration_${req.name}`, req.value);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.INTEGRATIONS_HAS_SECRET, async (_ev, rawName: unknown) => {
    const parsed = IntegrationSecretNameSchema.safeParse(rawName);
    if (!parsed.success) return false;
    return hasSecret(`integration_${parsed.data}`);
  });

  handleSecure(IpcChannels.INTEGRATIONS_CLEAR_SECRET, async (_ev, rawName: unknown) => {
    try {
      const name = IntegrationSecretNameSchema.parse(rawName);
      await deleteSecret(`integration_${name}`);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.INTEGRATIONS_TEST_NOTIFY, async () => {
    try {
      const res = await sendTestNotification();
      return SimpleResultSchema.parse(
        res.ok ? { ok: true, data: res.message } : { ok: false, error: res.message },
      );
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.INTEGRATIONS_PUBLISH_TRACKER, async (_ev, raw: unknown) => {
    try {
      const req = PublishTrackerRequestSchema.parse(raw);
      await assertActiveProjectTrusted(req.projectDir);
      const res = await publishReportToTracker(req.projectDir, req.reportRelPath);
      return SimpleResultSchema.parse(
        res.ok ? { ok: true, data: res.message } : { ok: false, error: res.message },
      );
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.KEYWORDS_LIST, () => getKeywordMetadata());

  handleSecure(IpcChannels.RUNNER_START, async (_ev, raw: unknown) => {
    try {
      const req = StartRunRequestSchema.parse(raw);
      await assertProjectTrusted(req.projectDir);
      const settings = await loadSettings();
      const gridAccessKey = settings.gridEnabled
        ? ((await getSecret('integration_grid_access_key')) ?? undefined)
        : undefined;
      runner.start(
        {
          ...req,
          browserExecutablePath: settings.browserExecutablePath,
          selfHealingEnabled: settings.selfHealingEnabled,
          grid: settings.gridEnabled
            ? {
                provider: settings.gridProvider,
                wsEndpoint: settings.gridWsEndpoint || undefined,
                username: settings.gridUsername || undefined,
                accessKey: gridAccessKey,
              }
            : undefined,
        },
        {
          onEvent: (event) => {
            const win = getMainWindow();
            if (win && !win.isDestroyed()) {
              win.webContents.send(IpcChannels.EVENT_RUNNER, event);
            }
          },
          onExit: (payload) => {
            const win = getMainWindow();
            if (win && !win.isDestroyed()) {
              win.webContents.send(IpcChannels.EVENT_RUNNER_EXIT, payload);
            }
            void sendPostRunNotificationIfEnabled(payload.reportDir);
          },
        },
      );
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.RUNNER_STOP, () => {
    const stopped = runner.stop();
    return SimpleResultSchema.parse({ ok: true, data: stopped ? 'stopped' : 'idle' });
  });

  handleSecure(IpcChannels.RUNNER_DEBUG_COMMAND, (_ev, raw: unknown) => {
    try {
      const cmd = DebugCommandSchema.parse(raw);
      runner.sendDebugCommand(cmd);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.RECORDER_START, async (_ev, raw: unknown) => {
    try {
      await assertActiveProjectTrusted();
      const req = StartRecorderRequestSchema.parse(raw);
      recorder.start(req, (event) => {
        const win = getMainWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send(IpcChannels.EVENT_RECORDER, event);
        }
      });
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.RECORDER_COMMAND, (_ev, raw: unknown) => {
    try {
      const cmd = RecorderCommandSchema.parse(raw);
      recorder.sendCommand(cmd);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.RECORDER_SAVE_RECORDING, async (_ev, raw: unknown) => {
    try {
      const req = SaveRecordingRequestSchema.parse(raw);
      const relPath = await saveRecordedArtifacts(req);
      return SimpleResultSchema.parse({ ok: true, data: relPath });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.RECORDER_SAVE_OBJECT, async (_ev, raw: unknown) => {
    try {
      const req = SaveSpiedObjectRequestSchema.parse(raw);
      const relPath = await saveSpiedTestObject(req);
      return SimpleResultSchema.parse({ ok: true, data: relPath });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.API_SEND_REQUEST, async (_ev, raw: unknown) => {
    try {
      const req = SendApiRequestSchema.parse(raw);
      await assertProjectTrusted(req.projectDir);
      const project = await loadProject(req.projectDir);
      const profileName = req.profileName ?? project.config.defaultProfile;
      const profile = project.profiles.get(profileName);
      const res = await executeApiRequest(req.request, profile?.variables ?? {});
      return ApiResponseResultSchema.parse({
        ok: true,
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
        body: res.body,
        durationMs: res.durationMs,
      });
    } catch (err) {
      return ApiResponseResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.GIT_STATUS, async (_ev, projectDir: unknown) => {
    if (typeof projectDir !== 'string' || !projectDir) {
      return GitStatusResponseSchema.parse({ isRepo: false, branch: '', files: [] });
    }
    return GitStatusResponseSchema.parse(await getGitStatus(projectDir));
  });

  handleSecure(IpcChannels.GIT_INIT, async (_ev, projectDir: unknown) => {
    try {
      if (typeof projectDir !== 'string' || !projectDir) throw new Error('Invalid projectDir');
      await assertProjectTrusted(projectDir);
      await gitInit(projectDir);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.GIT_STAGE, async (_ev, raw: unknown) => {
    try {
      const req = GitPathsRequestSchema.parse(raw);
      await gitStage(req.projectDir, req.paths);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.GIT_UNSTAGE, async (_ev, raw: unknown) => {
    try {
      const req = GitPathsRequestSchema.parse(raw);
      await gitUnstage(req.projectDir, req.paths);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.GIT_COMMIT, async (_ev, raw: unknown) => {
    try {
      const req = GitCommitRequestSchema.parse(raw);
      await assertProjectTrusted(req.projectDir);
      const out = await gitCommit(req.projectDir, req.message);
      return SimpleResultSchema.parse({ ok: true, data: out });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.GIT_DIFF, async (_ev, raw: unknown) => {
    try {
      const req = GitDiffRequestSchema.parse(raw);
      const diff = await gitDiff(req.projectDir, req.filePath);
      return SimpleResultSchema.parse({ ok: true, data: diff });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.AI_SET_API_KEY, async (_ev, raw: unknown) => {
    try {
      const req = SetApiKeyRequestSchema.parse(raw);
      await setSecret(`ai_key_${req.provider}`, req.apiKey);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.AI_HAS_API_KEY, async (_ev, rawProvider: unknown) => {
    const parsed = AiProviderSchema.safeParse(rawProvider);
    if (!parsed.success) return false;
    return hasSecret(`ai_key_${parsed.data}`);
  });

  handleSecure(IpcChannels.AI_CLEAR_API_KEY, async (_ev, rawProvider: unknown) => {
    try {
      const provider = AiProviderSchema.parse(rawProvider);
      await deleteSecret(`ai_key_${provider}`);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.AI_LIST_OLLAMA_MODELS, async (_ev, rawBaseUrl: unknown) => {
    try {
      const baseUrl =
        typeof rawBaseUrl === 'string' && rawBaseUrl ? rawBaseUrl : 'http://127.0.0.1:11434/v1';
      const models = await listOllamaModels(baseUrl);
      return { ok: true as const, models };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  });

  handleSecure(IpcChannels.AI_GENERATE_TEST_CASE, async (_ev, raw: unknown) => {
    try {
      const req = GenerateTestCaseRequestSchema.parse(raw);
      const settings = await loadSettings();
      const apiKey = await getSecret(`ai_key_${settings.aiProvider}`);
      const project = await loadProject(req.projectDir);
      const testCase = await generateTestCaseWithLlm({
        config: {
          provider: settings.aiProvider,
          baseUrl: settings.aiBaseUrl,
          model: settings.aiModel,
          apiKey,
        },
        prompt: req.prompt,
        caseName: req.caseName,
        keywords: getKeywordMetadata(),
        objectIds: Array.from(project.objects.keys()),
      });
      return GenerateTestCaseResponseSchema.parse({ ok: true, testCase });
    } catch (err) {
      return GenerateTestCaseResponseSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.HEALING_APPLY_SUGGESTION, async (_ev, raw: unknown) => {
    try {
      const req = ApplyHealingRequestSchema.parse(raw);
      const relPath = await applyHealedSelector(req);
      return SimpleResultSchema.parse({ ok: true, data: relPath });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.MOBILE_ENV_STATUS, async (_ev, rawServerUrl: unknown) => {
    const serverUrl =
      typeof rawServerUrl === 'string' && rawServerUrl ? rawServerUrl : 'http://127.0.0.1:4723';
    try {
      return MobileEnvStatusSchema.parse(await getMobileEnvironmentStatus(serverUrl));
    } catch (err) {
      return MobileEnvStatusSchema.parse({
        adbAvailable: false,
        appiumReady: false,
        appiumMessage: err instanceof Error ? err.message : 'Gagal memeriksa environment mobile',
        devices: [],
      });
    }
  });

  handleSecure(IpcChannels.MOBILE_INSPECT, async (_ev, raw: unknown) => {
    let client: AppiumClient | null = null;
    try {
      await assertActiveProjectTrusted();
      const req = MobileInspectRequestSchema.parse(raw);
      client = new AppiumClient(req.serverUrl);
      await client.createSession({
        platformName: req.platformName,
        deviceName: req.deviceName,
        app: req.app,
        appPackage: req.appPackage,
        appActivity: req.appActivity,
        bundleId: req.bundleId,
        udid: req.udid,
        platformVersion: req.platformVersion,
      });
      const [xml, screenshotBase64] = await Promise.all([
        client.getPageSource(),
        client.takeScreenshotBase64(),
      ]);
      const elements = parseMobilePageSource(xml);
      return MobileInspectResponseSchema.parse({ ok: true, screenshotBase64, elements });
    } catch (err) {
      return MobileInspectResponseSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      await client?.deleteSession();
    }
  });

  handleSecure(IpcChannels.DESKTOP_INSPECT, async (_ev, raw: unknown) => {
    try {
      await assertActiveProjectTrusted();
      const req = DesktopInspectRequestSchema.parse(raw);
      if (desktopClient) {
        await desktopClient.stop();
      }
      desktopClient = createDesktopAgent();
      desktopClient.start((node: DesktopUiNode) => {
        const win = getMainWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send(IpcChannels.EVENT_DESKTOP_RECORD, node);
        }
      });

      const win = req.appPath
        ? await desktopClient.send<DesktopUiNode>('launch', {
            appPath: req.appPath,
            windowTitleContains: req.windowTitleContains ?? '',
            timeoutMs: 10000,
          })
        : await desktopClient.send<DesktopUiNode>('attach', {
            windowTitleContains: req.windowTitleContains ?? '',
            timeoutMs: 5000,
          });

      const nodes = await desktopClient.send<DesktopUiNode[]>('inspect', { maxNodes: 100 });
      if (req.record) {
        await desktopClient.send('recordStart');
      }
      return DesktopInspectResponseSchema.parse({ ok: true, window: win, nodes });
    } catch (err) {
      return DesktopInspectResponseSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.DESKTOP_STOP, async () => {
    if (desktopClient) {
      await desktopClient.stop();
      desktopClient = null;
    }
    return SimpleResultSchema.parse({ ok: true });
  });

  handleSecure(IpcChannels.BROWSER_STATUS, () => {
    return BrowserInstallStatusSchema.parse(getBrowserInstallStatus());
  });

  handleSecure(IpcChannels.BROWSER_INSTALL, async (_ev, rawBrowser: unknown) => {
    try {
      const browser = BrowserTypeSchema.parse(rawBrowser);
      const res = await installPlaywrightBrowser(browser, (line) => {
        const win = getMainWindow();
        if (win && !win.isDestroyed()) {
          win.webContents.send(IpcChannels.EVENT_BROWSER_PROGRESS, line);
        }
      });
      return SimpleResultSchema.parse(res.ok ? { ok: true } : { ok: false, error: res.error });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  handleSecure(IpcChannels.APP_CHECK_UPDATES, async () => {
    return UpdateCheckResultSchema.parse(await checkForAppUpdates());
  });

  return {
    cleanup: () => {
      watcher.stop();
      runner.stop();
      recorder.stop();
      if (desktopClient) {
        void desktopClient.stop();
        desktopClient = null;
      }
    },
  };
}

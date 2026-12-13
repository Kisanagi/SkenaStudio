import { loadProject, validateProjectStatic } from '@skena/core';
import { executeApiRequest } from '@skena/plugin-api';
import { apiKeywordMetadata } from '@skena/plugin-api/metadata';
import { DesktopSidecarClient, type DesktopUiNode } from '@skena/plugin-desktop';
import { desktopKeywordMetadata } from '@skena/plugin-desktop/metadata';
import {
  AppiumClient,
  getMobileEnvironmentStatus,
  parseMobilePageSource,
} from '@skena/plugin-mobile';
import { mobileKeywordMetadata } from '@skena/plugin-mobile/metadata';
import { webKeywordMetadata } from '@skena/plugin-web/metadata';
import { BrowserTypeSchema } from '@skena/schema';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import {
  AiProviderSchema,
  ApiResponseResultSchema,
  AppInfoResponseSchema,
  ApplyHealingRequestSchema,
  BrowserInstallStatusSchema,
  CreateItemRequestSchema,
  CreateProjectRequestSchema,
  DebugCommandSchema,
  DesktopInspectRequestSchema,
  DesktopInspectResponseSchema,
  GenerateTestCaseRequestSchema,
  GenerateTestCaseResponseSchema,
  GitCommitRequestSchema,
  GitDiffRequestSchema,
  GitPathsRequestSchema,
  GitStatusResponseSchema,
  IpcChannels,
  KeywordMetaSchema,
  MobileEnvStatusSchema,
  MobileInspectRequestSchema,
  MobileInspectResponseSchema,
  OpenProjectRequestSchema,
  OpenProjectResponseSchema,
  ReadFileRequestSchema,
  RecorderCommandSchema,
  SaveRecordingRequestSchema,
  SaveSpiedObjectRequestSchema,
  SendApiRequestSchema,
  SetApiKeyRequestSchema,
  SimpleResultSchema,
  StartRecorderRequestSchema,
  StartRunRequestSchema,
  UpdateCheckResultSchema,
  UpdateSettingsRequestSchema,
  ValidateProjectRequestSchema,
  ValidationIssueSchema,
  WriteFileRequestSchema,
  type KeywordMeta,
} from '../shared/ipc.js';
import { generateTestCaseWithLlm, listOllamaModels } from './ai-service.js';
import { getBrowserInstallStatus, installPlaywrightBrowser } from './browser-installer.js';
import { getGitStatus, gitCommit, gitDiff, gitInit, gitStage, gitUnstage } from './git-service.js';
import { checkForAppUpdates } from './updater.js';
import { deleteSecret, getSecret, hasSecret, setSecret } from './secrets.js';
import {
  applyHealedSelector,
  createNewProject,
  createProjectItem,
  deleteProjectFile,
  listProjectReports,
  openExistingProject,
  ProjectWatcher,
  readProjectFile,
  readProjectReportHtml,
  resolveProjectReportPath,
  saveRecordedArtifacts,
  saveSpiedTestObject,
  writeProjectFile,
} from './project-service.js';
import { RecorderProcessService } from './recorder-service.js';
import { RunnerService } from './runner-service.js';
import { addRecentProject, loadSettings, saveSettings } from './settings.js';

function getKeywordMetadata(): KeywordMeta[] {
  return [
    ...webKeywordMetadata,
    ...apiKeywordMetadata,
    ...mobileKeywordMetadata,
    ...desktopKeywordMetadata,
  ].map((kw) => KeywordMetaSchema.parse(kw));
}

export function registerIpcHandlers(getMainWindow: () => BrowserWindow | null): {
  cleanup: () => void;
} {
  const watcher = new ProjectWatcher();
  const runner = new RunnerService();
  const recorder = new RecorderProcessService();
  let desktopClient: DesktopSidecarClient | null = null;

  const notifyProjectChanged = () => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IpcChannels.EVENT_PROJECT_CHANGED);
    }
  };

  ipcMain.handle(IpcChannels.APP_GET_INFO, () => {
    return AppInfoResponseSchema.parse({
      name: app.getName(),
      version: app.getVersion(),
      electron: process.versions.electron,
      node: process.versions.node,
      platform: process.platform,
    });
  });

  ipcMain.handle(IpcChannels.SETTINGS_GET, async () => loadSettings());

  ipcMain.handle(IpcChannels.SETTINGS_UPDATE, async (_ev, raw: unknown) => {
    const patch = UpdateSettingsRequestSchema.parse(raw);
    return saveSettings(patch);
  });

  ipcMain.handle(IpcChannels.DIALOG_PICK_DIRECTORY, async () => {
    const win = getMainWindow();
    const res = win
      ? await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    if (win && !win.isDestroyed()) {
      win.focus();
    }
    return res.canceled ? null : (res.filePaths[0] ?? null);
  });

  ipcMain.handle(IpcChannels.PROJECT_CREATE, async (_ev, raw: unknown) => {
    try {
      const req = CreateProjectRequestSchema.parse(raw);
      const project = await createNewProject(req.projectDir, req.name);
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

  ipcMain.handle(IpcChannels.PROJECT_OPEN, async (_ev, raw: unknown) => {
    try {
      const req = OpenProjectRequestSchema.parse(raw);
      const project = await openExistingProject(req.projectDir);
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

  ipcMain.handle(IpcChannels.PROJECT_READ_FILE, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.PROJECT_WRITE_FILE, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.PROJECT_CREATE_ITEM, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.PROJECT_DELETE_FILE, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.PROJECT_LIST_REPORTS, async (_ev, projectDir: unknown) => {
    if (typeof projectDir !== 'string' || !projectDir) return [];
    return listProjectReports(projectDir);
  });

  ipcMain.handle(IpcChannels.PROJECT_READ_REPORT_HTML, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.PROJECT_OPEN_REPORT_EXTERNAL, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.PROJECT_VALIDATE, async (_ev, raw: unknown) => {
    const req = ValidateProjectRequestSchema.parse(raw);
    const project = await loadProject(req.projectDir);
    const knownKeywords = getKeywordMetadata().map((k) => k.name);
    const issues = validateProjectStatic(project, knownKeywords, req.profileName);
    return issues.map((i) => ValidationIssueSchema.parse(i));
  });

  ipcMain.handle(IpcChannels.KEYWORDS_LIST, () => getKeywordMetadata());

  ipcMain.handle(IpcChannels.RUNNER_START, async (_ev, raw: unknown) => {
    try {
      const req = StartRunRequestSchema.parse(raw);
      const settings = await loadSettings();
      runner.start(
        {
          ...req,
          browserExecutablePath: settings.browserExecutablePath,
          selfHealingEnabled: settings.selfHealingEnabled,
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

  ipcMain.handle(IpcChannels.RUNNER_STOP, () => {
    const stopped = runner.stop();
    return SimpleResultSchema.parse({ ok: true, data: stopped ? 'stopped' : 'idle' });
  });

  ipcMain.handle(IpcChannels.RUNNER_DEBUG_COMMAND, (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.RECORDER_START, (_ev, raw: unknown) => {
    try {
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

  ipcMain.handle(IpcChannels.RECORDER_COMMAND, (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.RECORDER_SAVE_RECORDING, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.RECORDER_SAVE_OBJECT, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.API_SEND_REQUEST, async (_ev, raw: unknown) => {
    try {
      const req = SendApiRequestSchema.parse(raw);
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

  ipcMain.handle(IpcChannels.GIT_STATUS, async (_ev, projectDir: unknown) => {
    if (typeof projectDir !== 'string' || !projectDir) {
      return GitStatusResponseSchema.parse({ isRepo: false, branch: '', files: [] });
    }
    return GitStatusResponseSchema.parse(await getGitStatus(projectDir));
  });

  ipcMain.handle(IpcChannels.GIT_INIT, async (_ev, projectDir: unknown) => {
    try {
      if (typeof projectDir !== 'string' || !projectDir) throw new Error('Invalid projectDir');
      await gitInit(projectDir);
      return SimpleResultSchema.parse({ ok: true });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  ipcMain.handle(IpcChannels.GIT_STAGE, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.GIT_UNSTAGE, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.GIT_COMMIT, async (_ev, raw: unknown) => {
    try {
      const req = GitCommitRequestSchema.parse(raw);
      const out = await gitCommit(req.projectDir, req.message);
      return SimpleResultSchema.parse({ ok: true, data: out });
    } catch (err) {
      return SimpleResultSchema.parse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  ipcMain.handle(IpcChannels.GIT_DIFF, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.AI_SET_API_KEY, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.AI_HAS_API_KEY, async (_ev, rawProvider: unknown) => {
    const parsed = AiProviderSchema.safeParse(rawProvider);
    if (!parsed.success) return false;
    return hasSecret(`ai_key_${parsed.data}`);
  });

  ipcMain.handle(IpcChannels.AI_CLEAR_API_KEY, async (_ev, rawProvider: unknown) => {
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

  ipcMain.handle(IpcChannels.AI_LIST_OLLAMA_MODELS, async (_ev, rawBaseUrl: unknown) => {
    try {
      const baseUrl =
        typeof rawBaseUrl === 'string' && rawBaseUrl ? rawBaseUrl : 'http://127.0.0.1:11434/v1';
      const models = await listOllamaModels(baseUrl);
      return { ok: true as const, models };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle(IpcChannels.AI_GENERATE_TEST_CASE, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.HEALING_APPLY_SUGGESTION, async (_ev, raw: unknown) => {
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

  ipcMain.handle(IpcChannels.MOBILE_ENV_STATUS, async (_ev, rawServerUrl: unknown) => {
    const serverUrl =
      typeof rawServerUrl === 'string' && rawServerUrl ? rawServerUrl : 'http://127.0.0.1:4723';
    return MobileEnvStatusSchema.parse(await getMobileEnvironmentStatus(serverUrl));
  });

  ipcMain.handle(IpcChannels.MOBILE_INSPECT, async (_ev, raw: unknown) => {
    const req = MobileInspectRequestSchema.parse(raw);
    const client = new AppiumClient(req.serverUrl);
    try {
      await client.createSession({
        platformName: req.platformName,
        deviceName: req.deviceName,
        app: req.app,
        appPackage: req.appPackage,
        appActivity: req.appActivity,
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
      await client.deleteSession();
    }
  });

  ipcMain.handle(IpcChannels.DESKTOP_INSPECT, async (_ev, raw: unknown) => {
    try {
      const req = DesktopInspectRequestSchema.parse(raw);
      if (desktopClient) {
        await desktopClient.stop();
      }
      desktopClient = new DesktopSidecarClient();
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

  ipcMain.handle(IpcChannels.DESKTOP_STOP, async () => {
    if (desktopClient) {
      await desktopClient.stop();
      desktopClient = null;
    }
    return SimpleResultSchema.parse({ ok: true });
  });

  ipcMain.handle(IpcChannels.BROWSER_STATUS, () => {
    return BrowserInstallStatusSchema.parse(getBrowserInstallStatus());
  });

  ipcMain.handle(IpcChannels.BROWSER_INSTALL, async (_ev, rawBrowser: unknown) => {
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

  ipcMain.handle(IpcChannels.APP_CHECK_UPDATES, async () => {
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

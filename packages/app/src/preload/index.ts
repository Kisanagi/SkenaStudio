import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IpcChannels } from '../shared/channels.js';
import type { SkenaBridge } from '../shared/ipc.js';

const bridge: SkenaBridge = {
  getAppInfo: () => ipcRenderer.invoke(IpcChannels.APP_GET_INFO),
  getSettings: () => ipcRenderer.invoke(IpcChannels.SETTINGS_GET),
  updateSettings: (patch) => ipcRenderer.invoke(IpcChannels.SETTINGS_UPDATE, patch),
  pickDirectory: () => ipcRenderer.invoke(IpcChannels.DIALOG_PICK_DIRECTORY),
  createProject: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_CREATE, req),
  openProject: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_OPEN, req),
  readFile: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_READ_FILE, req),
  writeFile: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_WRITE_FILE, req),
  createItem: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_CREATE_ITEM, req),
  deleteFile: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_DELETE_FILE, req),
  renameFile: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_RENAME_FILE, req),
  duplicateFile: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_DUPLICATE_FILE, req),
  createFolder: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_CREATE_FOLDER, req),
  searchProject: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_SEARCH, req),
  findUsages: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_FIND_USAGES, req),
  readTestData: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_READ_TEST_DATA, req),
  listReports: (projectDir) => ipcRenderer.invoke(IpcChannels.PROJECT_LIST_REPORTS, projectDir),
  readReportHtml: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_READ_REPORT_HTML, req),
  openReportExternal: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_OPEN_REPORT_EXTERNAL, req),
  validateProject: (req) => ipcRenderer.invoke(IpcChannels.PROJECT_VALIDATE, req),
  getProjectAnalytics: (projectDir) =>
    ipcRenderer.invoke(IpcChannels.PROJECT_GET_ANALYTICS, projectDir),
  listPluginCatalog: () => ipcRenderer.invoke(IpcChannels.PLUGINS_LIST_CATALOG),
  updateProjectPlugins: (req) => ipcRenderer.invoke(IpcChannels.PLUGINS_UPDATE_PROJECT, req),
  createStarterPlugin: (req) => ipcRenderer.invoke(IpcChannels.PLUGINS_CREATE_STARTER, req),
  setIntegrationSecret: (req) => ipcRenderer.invoke(IpcChannels.INTEGRATIONS_SET_SECRET, req),
  hasIntegrationSecret: (name) => ipcRenderer.invoke(IpcChannels.INTEGRATIONS_HAS_SECRET, name),
  clearIntegrationSecret: (name) => ipcRenderer.invoke(IpcChannels.INTEGRATIONS_CLEAR_SECRET, name),
  testNotification: () => ipcRenderer.invoke(IpcChannels.INTEGRATIONS_TEST_NOTIFY),
  publishToTracker: (req) => ipcRenderer.invoke(IpcChannels.INTEGRATIONS_PUBLISH_TRACKER, req),
  listKeywords: () => ipcRenderer.invoke(IpcChannels.KEYWORDS_LIST),
  startRun: (req) => ipcRenderer.invoke(IpcChannels.RUNNER_START, req),
  stopRun: () => ipcRenderer.invoke(IpcChannels.RUNNER_STOP),
  sendDebugCommand: (cmd) => ipcRenderer.invoke(IpcChannels.RUNNER_DEBUG_COMMAND, cmd),
  startRecorder: (req) => ipcRenderer.invoke(IpcChannels.RECORDER_START, req),
  sendRecorderCommand: (cmd) => ipcRenderer.invoke(IpcChannels.RECORDER_COMMAND, cmd),
  saveRecording: (req) => ipcRenderer.invoke(IpcChannels.RECORDER_SAVE_RECORDING, req),
  saveSpiedObject: (req) => ipcRenderer.invoke(IpcChannels.RECORDER_SAVE_OBJECT, req),
  sendApiRequest: (req) => ipcRenderer.invoke(IpcChannels.API_SEND_REQUEST, req),
  gitStatus: (projectDir) => ipcRenderer.invoke(IpcChannels.GIT_STATUS, projectDir),
  gitInit: (projectDir) => ipcRenderer.invoke(IpcChannels.GIT_INIT, projectDir),
  gitStage: (req) => ipcRenderer.invoke(IpcChannels.GIT_STAGE, req),
  gitUnstage: (req) => ipcRenderer.invoke(IpcChannels.GIT_UNSTAGE, req),
  gitCommit: (req) => ipcRenderer.invoke(IpcChannels.GIT_COMMIT, req),
  gitDiff: (req) => ipcRenderer.invoke(IpcChannels.GIT_DIFF, req),
  setAiApiKey: (req) => ipcRenderer.invoke(IpcChannels.AI_SET_API_KEY, req),
  hasAiApiKey: (provider) => ipcRenderer.invoke(IpcChannels.AI_HAS_API_KEY, provider),
  clearAiApiKey: (provider) => ipcRenderer.invoke(IpcChannels.AI_CLEAR_API_KEY, provider),
  listOllamaModels: (baseUrl) => ipcRenderer.invoke(IpcChannels.AI_LIST_OLLAMA_MODELS, baseUrl),
  generateTestCase: (req) => ipcRenderer.invoke(IpcChannels.AI_GENERATE_TEST_CASE, req),
  applyHealingSuggestion: (req) => ipcRenderer.invoke(IpcChannels.HEALING_APPLY_SUGGESTION, req),
  getMobileEnvStatus: (serverUrl) => ipcRenderer.invoke(IpcChannels.MOBILE_ENV_STATUS, serverUrl),
  inspectMobileApp: (req) => ipcRenderer.invoke(IpcChannels.MOBILE_INSPECT, req),
  inspectDesktopApp: (req) => ipcRenderer.invoke(IpcChannels.DESKTOP_INSPECT, req),
  stopDesktopSession: () => ipcRenderer.invoke(IpcChannels.DESKTOP_STOP),
  getBrowserStatus: () => ipcRenderer.invoke(IpcChannels.BROWSER_STATUS),
  installBrowser: (browser) => ipcRenderer.invoke(IpcChannels.BROWSER_INSTALL, browser),
  checkForUpdates: () => ipcRenderer.invoke(IpcChannels.APP_CHECK_UPDATES),
  onRunnerEvent: (cb) => {
    const handler = (_ev: IpcRendererEvent, payload: Parameters<typeof cb>[0]) => cb(payload);
    ipcRenderer.on(IpcChannels.EVENT_RUNNER, handler);
    return () => ipcRenderer.removeListener(IpcChannels.EVENT_RUNNER, handler);
  },
  onRunnerExit: (cb) => {
    const handler = (_ev: IpcRendererEvent, payload: Parameters<typeof cb>[0]) => cb(payload);
    ipcRenderer.on(IpcChannels.EVENT_RUNNER_EXIT, handler);
    return () => ipcRenderer.removeListener(IpcChannels.EVENT_RUNNER_EXIT, handler);
  },
  onProjectChanged: (cb) => {
    const handler = () => cb();
    ipcRenderer.on(IpcChannels.EVENT_PROJECT_CHANGED, handler);
    return () => ipcRenderer.removeListener(IpcChannels.EVENT_PROJECT_CHANGED, handler);
  },
  onRecorderEvent: (cb) => {
    const handler = (_ev: IpcRendererEvent, payload: Parameters<typeof cb>[0]) => cb(payload);
    ipcRenderer.on(IpcChannels.EVENT_RECORDER, handler);
    return () => ipcRenderer.removeListener(IpcChannels.EVENT_RECORDER, handler);
  },
  onDesktopRecordEvent: (cb) => {
    const handler = (_ev: IpcRendererEvent, payload: Parameters<typeof cb>[0]) => cb(payload);
    ipcRenderer.on(IpcChannels.EVENT_DESKTOP_RECORD, handler);
    return () => ipcRenderer.removeListener(IpcChannels.EVENT_DESKTOP_RECORD, handler);
  },
  onBrowserProgress: (cb) => {
    const handler = (_ev: IpcRendererEvent, line: string) => cb(line);
    ipcRenderer.on(IpcChannels.EVENT_BROWSER_PROGRESS, handler);
    return () => ipcRenderer.removeListener(IpcChannels.EVENT_BROWSER_PROGRESS, handler);
  },
  onMenuAction: (cb) => {
    const handler = (_ev: IpcRendererEvent, action: Parameters<typeof cb>[0]) => cb(action);
    ipcRenderer.on(IpcChannels.EVENT_MENU_ACTION, handler);
    return () => ipcRenderer.removeListener(IpcChannels.EVENT_MENU_ACTION, handler);
  },
};

contextBridge.exposeInMainWorld('skena', bridge);

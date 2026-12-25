import type { EngineEvent } from '@skena/core';
import type { BrowserType, SelectorType } from '@skena/schema';
import { create } from 'zustand';
import type {
  AppSettings,
  KeywordMeta,
  ProjectSummary,
  ReportEntry,
  RunnerExitPayload,
  SpiedElement,
  TreeNode,
  ValidationIssueDto,
} from '../../shared/ipc.js';

function collectFilePaths(nodes: TreeNode[], out = new Set<string>()): Set<string> {
  for (const node of nodes) {
    if (node.kind === 'file') {
      out.add(node.relPath);
    } else if (node.children) {
      collectFilePaths(node.children, out);
    }
  }
  return out;
}

export interface OpenTab {
  relPath: string;
  name: string;
  content: string;
  isDirty: boolean;
  undoStack: string[];
  redoStack: string[];
}

export interface StepStatusItem {
  caseId: string;
  stepId: string;
  keyword: string;
  status: 'running' | 'passed' | 'failed';
  durationMs?: number;
  message?: string;
}

export interface LogLine {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'pass';
  text: string;
}

export interface HealedSuggestion {
  id: string;
  objectId: string;
  originalType: string;
  originalValue: string;
  healedType: SelectorType;
  healedValue: string;
  timestamp: string;
}

export interface DebugPausedState {
  caseId: string;
  stepId: string;
  stepIndex: number;
  keyword: string;
  reason: 'breakpoint' | 'step' | 'pause';
  variables: Record<string, unknown>;
  profileVariables: Record<string, unknown>;
}

export interface RunCaseOptions {
  fromStepId?: string;
  stepIds?: string[];
  debug?: boolean;
  startPaused?: boolean;
}

interface IdeState {
  settings: AppSettings;
  project: ProjectSummary | null;
  reports: ReportEntry[];
  keywords: KeywordMeta[];
  openTabs: OpenTab[];
  activeTabPath: string | null;
  selectedBrowser: BrowserType;
  selectedProfile: string;
  selectedSuite: string;
  isHeaded: boolean;
  isRunning: boolean;
  isDebugMode: boolean;
  debugTargetCasePath: string | null;
  debugPaused: DebugPausedState | null;
  breakpointsByCase: Record<string, string[]>;
  watchExpressions: string[];
  projectIssues: ValidationIssueDto[];
  logs: LogLine[];
  stepStatuses: StepStatusItem[];
  healedSuggestions: HealedSuggestion[];
  activeReportHtml: string | null;
  activeReportRelPath: string | null;
  bottomTab: 'console' | 'steps' | 'variables' | 'problems' | 'healing' | 'report';
  showWelcomeModal: boolean;
  showSettingsModal: boolean;
  showGitModal: boolean;
  showAiModal: boolean;
  showMobileModal: boolean;
  showDesktopModal: boolean;
  showSearchModal: boolean;
  showAnalyticsModal: boolean;
  showPluginsModal: boolean;
  searchInitialQuery: string;
  searchMode: 'search' | 'usages';
  recorderModalMode: 'record' | 'spy' | null;
  repickTarget: { objectId: string; onPick?: (el: SpiedElement) => void } | null;
  statusMessage: string | null;

  init: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  isProjectTrusted: () => boolean;
  setCurrentProjectTrust: (trusted: boolean) => Promise<void>;
  openProject: (dir: string) => Promise<string | null>;
  createProject: (dir: string, name: string) => Promise<string | null>;
  refreshProject: () => Promise<void>;
  openFile: (relPath: string) => Promise<void>;
  updateTabContent: (relPath: string, content: string) => void;
  undoTab: (relPath: string) => void;
  redoTab: (relPath: string) => void;
  saveTab: (relPath: string) => Promise<void>;
  saveAllTabs: () => Promise<void>;
  closeTab: (relPath: string) => void;
  createItem: (
    kind:
      | 'testCase'
      | 'object'
      | 'api'
      | 'suite'
      | 'collection'
      | 'profile'
      | 'keyword'
      | 'listener'
      | 'dataFile',
    name: string,
  ) => Promise<void>;
  deleteFile: (relPath: string) => Promise<void>;
  renameFile: (relPath: string, newName: string) => Promise<void>;
  duplicateFile: (relPath: string) => Promise<void>;
  createFolder: (parentRelPath: string, folderName: string) => Promise<void>;
  deleteAllReports: () => Promise<void>;
  openReportHtml: (relPath: string) => Promise<void>;
  openActiveReportExternal: () => Promise<void>;
  setSelectedBrowser: (browser: BrowserType) => void;
  setSelectedProfile: (profile: string) => void;
  setSelectedSuite: (suite: string) => void;
  setIsHeaded: (isHeaded: boolean) => void;
  setBottomTab: (
    tab: 'console' | 'steps' | 'variables' | 'problems' | 'healing' | 'report',
  ) => void;
  toggleBreakpoint: (caseRelPath: string, stepId: string) => void;
  addWatchExpression: (expr: string) => void;
  removeWatchExpression: (expr: string) => void;
  validateCurrentProject: () => Promise<void>;
  setShowWelcomeModal: (show: boolean) => void;
  setShowSettingsModal: (show: boolean) => void;
  setShowGitModal: (show: boolean) => void;
  setShowAiModal: (show: boolean) => void;
  setShowMobileModal: (show: boolean) => void;
  setShowDesktopModal: (show: boolean) => void;
  setShowSearchModal: (show: boolean) => void;
  setShowAnalyticsModal: (show: boolean) => void;
  setShowPluginsModal: (show: boolean) => void;
  openSearchModal: (initialQuery?: string, mode?: 'search' | 'usages') => void;
  setRecorderModalMode: (mode: 'record' | 'spy' | null) => void;
  openRepickModal: (objectId: string, onPick?: (el: SpiedElement) => void) => void;
  acceptHealing: (suggestion: HealedSuggestion) => Promise<void>;
  rejectHealing: (id: string) => void;
  startRun: (suiteOverride?: string) => Promise<void>;
  startCaseRun: (caseRelPath: string, opts?: RunCaseOptions) => Promise<void>;
  debugPause: () => Promise<void>;
  debugResume: () => Promise<void>;
  debugStepOver: () => Promise<void>;
  stopRun: () => Promise<void>;
  handleRunnerEvent: (event: EngineEvent) => void;
  handleRunnerExit: (payload: RunnerExitPayload) => Promise<void>;
}

export const useIdeStore = create<IdeState>((set, get) => ({
  settings: {
    theme: 'dark',
    language: 'id',
    browserExecutablePath: '',
    recentProjects: [],
    trustedProjects: [],
    selfHealingEnabled: true,
    telemetryEnabled: false,
    aiProvider: 'ollama',
    aiBaseUrl: 'http://127.0.0.1:11434/v1',
    aiModel: 'qwen2.5-coder:7b',
    gridEnabled: false,
    gridProvider: 'playwright-grid',
    gridWsEndpoint: '',
    gridUsername: '',
    notifyEnabled: false,
    notifyChannel: 'slack',
    notifyWebhookUrl: '',
    notifyOnlyOnFailure: false,
    notifyEmailFrom: '',
    notifyEmailTo: '',
    trackerEnabled: false,
    trackerProvider: 'jira',
    trackerBaseUrl: '',
    trackerUsername: '',
    trackerProjectKey: '',
    trackerTestRailRunId: '',
  },
  project: null,
  reports: [],
  keywords: [],
  openTabs: [],
  activeTabPath: null,
  selectedBrowser: 'chromium',
  selectedProfile: 'default',
  selectedSuite: '',
  isHeaded: false,
  isRunning: false,
  isDebugMode: false,
  debugTargetCasePath: null,
  debugPaused: null,
  breakpointsByCase: {},
  watchExpressions: ['baseUrl'],
  projectIssues: [],
  logs: [],
  stepStatuses: [],
  healedSuggestions: [],
  activeReportHtml: null,
  activeReportRelPath: null,
  bottomTab: 'console',
  showWelcomeModal: true,
  showSettingsModal: false,
  showGitModal: false,
  showAiModal: false,
  showMobileModal: false,
  showDesktopModal: false,
  showSearchModal: false,
  showAnalyticsModal: false,
  showPluginsModal: false,
  searchInitialQuery: '',
  searchMode: 'search',
  recorderModalMode: null,
  repickTarget: null,
  statusMessage: null,

  init: async () => {
    const api = window.skena;
    if (!api) return;
    const [settings, keywords] = await Promise.all([api.getSettings(), api.listKeywords()]);
    document.documentElement.dataset.theme = settings.theme;
    set({ settings, keywords });
  },

  updateSettings: async (patch) => {
    const api = window.skena;
    if (!api) return;
    const updated = await api.updateSettings(patch);
    document.documentElement.dataset.theme = updated.theme;
    set({ settings: updated });
  },

  isProjectTrusted: () => {
    const { project, settings } = get();
    if (!project) return false;
    const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    const target = norm(project.rootDir);
    return settings.trustedProjects.some((p) => norm(p) === target);
  },

  setCurrentProjectTrust: async (trusted) => {
    const { project, settings } = get();
    if (!project) return;
    const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    const target = norm(project.rootDir);
    const filtered = settings.trustedProjects.filter((p) => norm(p) !== target);
    const next = trusted ? [project.rootDir, ...filtered] : filtered;
    await get().updateSettings({ trustedProjects: next });
    set({
      statusMessage: trusted
        ? `Workspace Trusted: ${project.config.name}`
        : `Mode Terbatas diaktifkan untuk ${project.config.name}`,
    });
  },

  openProject: async (dir) => {
    const api = window.skena;
    if (!api) return 'Bridge unavailable';
    const res = await api.openProject({ projectDir: dir });
    if (!res.ok) return res.error;

    const [settings, reports, issues] = await Promise.all([
      api.getSettings(),
      api.listReports(res.project.rootDir),
      api.validateProject({
        projectDir: res.project.rootDir,
        profileName: res.project.profiles[0] ?? res.project.config.defaultProfile,
      }),
    ]);

    set({
      project: res.project,
      settings,
      reports,
      projectIssues: issues,
      openTabs: [],
      activeTabPath: null,
      selectedBrowser: res.project.config.defaultBrowser,
      selectedProfile: res.project.profiles[0] ?? res.project.config.defaultProfile,
      selectedSuite: res.project.testSuites[0] ?? '',
      showWelcomeModal: false,
      statusMessage: `Opened ${res.project.config.name}`,
    });
    return null;
  },

  createProject: async (dir, name) => {
    const api = window.skena;
    if (!api) return 'Bridge unavailable';
    const res = await api.createProject({ projectDir: dir, name });
    if (!res.ok) return res.error;
    const settings = await api.getSettings();
    set({
      project: res.project,
      settings,
      reports: [],
      openTabs: [],
      activeTabPath: null,
      selectedBrowser: res.project.config.defaultBrowser,
      selectedProfile: res.project.profiles[0] ?? 'default',
      selectedSuite: res.project.testSuites[0] ?? '',
      showWelcomeModal: false,
      statusMessage: `Created ${res.project.config.name}`,
    });
    return null;
  },

  refreshProject: async () => {
    const api = window.skena;
    const project = get().project;
    if (!api || !project) return;
    const res = await api.openProject({ projectDir: project.rootDir });
    if (res.ok) {
      const state = get();
      const nextProfile = res.project.profiles.includes(state.selectedProfile)
        ? state.selectedProfile
        : (res.project.profiles[0] ?? res.project.config.defaultProfile);
      const [reports, issues] = await Promise.all([
        api.listReports(res.project.rootDir),
        api.validateProject({ projectDir: res.project.rootDir, profileName: nextProfile }),
      ]);
      const existingFiles = collectFilePaths(res.project.tree);
      const nextTabs = state.openTabs.filter((tab) => existingFiles.has(tab.relPath));
      const nextActiveTab =
        state.activeTabPath && existingFiles.has(state.activeTabPath)
          ? state.activeTabPath
          : (nextTabs[nextTabs.length - 1]?.relPath ?? null);
      const allRunnableSuites = [...res.project.testSuites, ...res.project.testSuiteCollections];
      const nextSuite = allRunnableSuites.includes(state.selectedSuite)
        ? state.selectedSuite
        : (allRunnableSuites[0] ?? '');
      const reportStillExists =
        state.activeReportRelPath !== null &&
        reports.some((r) => r.relPath === state.activeReportRelPath);

      set({
        project: res.project,
        reports,
        projectIssues: issues,
        openTabs: nextTabs,
        activeTabPath: nextActiveTab,
        selectedSuite: nextSuite,
        selectedProfile: nextProfile,
        activeReportHtml: reportStillExists ? state.activeReportHtml : null,
        activeReportRelPath: reportStillExists ? state.activeReportRelPath : null,
      });
    }
  },

  openFile: async (relPath) => {
    const api = window.skena;
    const project = get().project;
    if (!api || !project) return;

    const existing = get().openTabs.find((t) => t.relPath === relPath);
    if (existing) {
      set({ activeTabPath: relPath });
      return;
    }

    const name = relPath.split('/').pop() ?? relPath;
    // Binary Excel spreadsheets are previewed via readTestData IPC, never loaded as UTF-8 text.
    if (/\.xlsx$/i.test(relPath)) {
      set((state) => ({
        openTabs: [
          ...state.openTabs,
          { relPath, name, content: '', isDirty: false, undoStack: [], redoStack: [] },
        ],
        activeTabPath: relPath,
      }));
      return;
    }

    const res = await api.readFile({ projectDir: project.rootDir, relPath });
    if (!res.ok) {
      set({ statusMessage: `Failed to open ${relPath}: ${res.error}` });
      return;
    }

    set((state) => ({
      openTabs: [
        ...state.openTabs,
        { relPath, name, content: res.data ?? '', isDirty: false, undoStack: [], redoStack: [] },
      ],
      activeTabPath: relPath,
    }));
  },

  updateTabContent: (relPath, content) => {
    set((state) => ({
      openTabs: state.openTabs.map((tab) => {
        if (tab.relPath !== relPath || tab.content === content) return tab;
        const undoStack = [...tab.undoStack, tab.content].slice(-100);
        return { ...tab, content, isDirty: true, undoStack, redoStack: [] };
      }),
    }));
  },

  undoTab: (relPath) => {
    set((state) => ({
      openTabs: state.openTabs.map((tab) => {
        if (tab.relPath !== relPath || tab.undoStack.length === 0) return tab;
        const prev = tab.undoStack[tab.undoStack.length - 1]!;
        return {
          ...tab,
          content: prev,
          isDirty: true,
          undoStack: tab.undoStack.slice(0, -1),
          redoStack: [...tab.redoStack, tab.content].slice(-100),
        };
      }),
    }));
  },

  redoTab: (relPath) => {
    set((state) => ({
      openTabs: state.openTabs.map((tab) => {
        if (tab.relPath !== relPath || tab.redoStack.length === 0) return tab;
        const next = tab.redoStack[tab.redoStack.length - 1]!;
        return {
          ...tab,
          content: next,
          isDirty: true,
          undoStack: [...tab.undoStack, tab.content].slice(-100),
          redoStack: tab.redoStack.slice(0, -1),
        };
      }),
    }));
  },

  saveTab: async (relPath) => {
    const api = window.skena;
    const project = get().project;
    const tab = get().openTabs.find((t) => t.relPath === relPath);
    if (!api || !project || !tab || /\.xlsx$/i.test(tab.relPath)) return;

    const res = await api.writeFile({
      projectDir: project.rootDir,
      relPath: tab.relPath,
      content: tab.content,
    });
    if (res.ok) {
      set((state) => ({
        openTabs: state.openTabs.map((t) => (t.relPath === relPath ? { ...t, isDirty: false } : t)),
        statusMessage: `Saved ${tab.name}`,
      }));
      await get().refreshProject();
    } else {
      set({ statusMessage: `Save failed: ${res.error}` });
    }
  },

  saveAllTabs: async () => {
    const dirtyTabs = get().openTabs.filter((t) => t.isDirty);
    for (const tab of dirtyTabs) {
      await get().saveTab(tab.relPath);
    }
  },

  closeTab: (relPath) => {
    set((state) => {
      const next = state.openTabs.filter((t) => t.relPath !== relPath);
      const active =
        state.activeTabPath === relPath
          ? (next[next.length - 1]?.relPath ?? null)
          : state.activeTabPath;
      return { openTabs: next, activeTabPath: active };
    });
  },

  createItem: async (kind, name) => {
    const api = window.skena;
    const project = get().project;
    if (!api || !project || !name.trim()) return;
    const res = await api.createItem({ projectDir: project.rootDir, kind, name: name.trim() });
    if (res.ok && res.data) {
      await get().refreshProject();
      if (kind === 'suite' || kind === 'collection') {
        set({ selectedSuite: res.data });
      }
      await get().openFile(res.data);
    }
  },

  renameFile: async (relPath, newName) => {
    const api = window.skena;
    const project = get().project;
    if (!api || !project || !newName.trim()) return;
    const res = await api.renameFile({
      projectDir: project.rootDir,
      relPath,
      newName: newName.trim(),
    });
    if (res.ok && res.data) {
      const oldNorm = relPath.replace(/\\/g, '/');
      const nextRel = res.data.replace(/\\/g, '/');
      const remapPath = (p: string): string => {
        if (p === oldNorm) return nextRel;
        if (p.startsWith(`${oldNorm}/`)) return `${nextRel}${p.slice(oldNorm.length)}`;
        return p;
      };
      set((state) => ({
        openTabs: state.openTabs.map((tab) => {
          const updatedPath = remapPath(tab.relPath);
          if (updatedPath === tab.relPath) return tab;
          return {
            ...tab,
            relPath: updatedPath,
            name: updatedPath.split('/').pop() ?? updatedPath,
          };
        }),
        activeTabPath: state.activeTabPath ? remapPath(state.activeTabPath) : null,
        statusMessage: `Renamed → ${nextRel}`,
      }));
      await get().refreshProject();
    } else if (!res.ok) {
      set({ statusMessage: `Gagal rename: ${res.error}` });
    }
  },

  duplicateFile: async (relPath) => {
    const api = window.skena;
    const project = get().project;
    if (!api || !project) return;
    const res = await api.duplicateFile({ projectDir: project.rootDir, relPath });
    if (res.ok && res.data) {
      await get().refreshProject();
      await get().openFile(res.data);
      set({ statusMessage: `Duplicated → ${res.data}` });
    } else if (!res.ok) {
      set({ statusMessage: `Gagal duplikasi: ${res.error}` });
    }
  },

  createFolder: async (parentRelPath, folderName) => {
    const api = window.skena;
    const project = get().project;
    if (!api || !project || !folderName.trim()) return;
    const res = await api.createFolder({
      projectDir: project.rootDir,
      parentRelPath,
      folderName: folderName.trim(),
    });
    if (res.ok) {
      set({ statusMessage: `Folder dibuat: ${res.data ?? folderName}` });
      await get().refreshProject();
    } else {
      set({ statusMessage: `Gagal membuat folder: ${res.error}` });
    }
  },

  deleteFile: async (relPath) => {
    const api = window.skena;
    const project = get().project;
    if (!api || !project || relPath === 'project.json') return;
    const res = await api.deleteFile({ projectDir: project.rootDir, relPath });
    if (res.ok) {
      const normalized = relPath.replace(/\\/g, '/');
      set((state) => {
        const nextTabs = state.openTabs.filter(
          (tab) => tab.relPath !== normalized && !tab.relPath.startsWith(`${normalized}/`),
        );
        const nextActive =
          state.activeTabPath && nextTabs.some((t) => t.relPath === state.activeTabPath)
            ? state.activeTabPath
            : (nextTabs[nextTabs.length - 1]?.relPath ?? null);
        const clearReport =
          state.activeReportRelPath === normalized ||
          (state.activeReportRelPath !== null &&
            state.activeReportRelPath.startsWith(`${normalized}/`));
        return {
          openTabs: nextTabs,
          activeTabPath: nextActive,
          activeReportHtml: clearReport ? null : state.activeReportHtml,
          activeReportRelPath: clearReport ? null : state.activeReportRelPath,
          statusMessage: `Dihapus: ${normalized}`,
        };
      });
      await get().refreshProject();
    } else {
      set({ statusMessage: `Gagal menghapus: ${res.error}` });
    }
  },

  deleteAllReports: async () => {
    const api = window.skena;
    const { project, reports } = get();
    if (!api || !project || reports.length === 0) return;
    for (const rep of reports) {
      await api.deleteFile({ projectDir: project.rootDir, relPath: rep.relPath });
    }
    set({
      activeReportHtml: null,
      activeReportRelPath: null,
      statusMessage: `Menghapus ${reports.length} laporan`,
    });
    await get().refreshProject();
  },

  openReportHtml: async (relPath) => {
    const api = window.skena;
    const project = get().project;
    if (!api || !project) return;
    const res = await api.readReportHtml({ projectDir: project.rootDir, relPath });
    if (res.ok && res.data) {
      set({ activeReportHtml: res.data, activeReportRelPath: relPath, bottomTab: 'report' });
    }
  },

  openActiveReportExternal: async () => {
    const api = window.skena;
    const { project, activeReportRelPath } = get();
    if (!api || !project || !activeReportRelPath) return;
    const res = await api.openReportExternal({
      projectDir: project.rootDir,
      relPath: activeReportRelPath,
    });
    if (!res.ok) {
      set({ statusMessage: `Failed to open report: ${res.error}` });
    }
  },

  setSelectedBrowser: (selectedBrowser) => set({ selectedBrowser }),
  setSelectedProfile: (selectedProfile) => {
    set({ selectedProfile });
    void get().validateCurrentProject();
  },
  setSelectedSuite: (selectedSuite) => set({ selectedSuite }),
  setIsHeaded: (isHeaded) => set({ isHeaded }),
  setBottomTab: (bottomTab) => set({ bottomTab }),

  toggleBreakpoint: (caseRelPath, stepId) => {
    set((state) => {
      const current = state.breakpointsByCase[caseRelPath] ?? [];
      const next = current.includes(stepId)
        ? current.filter((id) => id !== stepId)
        : [...current, stepId];
      if (state.isRunning && state.isDebugMode && state.debugTargetCasePath === caseRelPath) {
        void window.skena?.sendDebugCommand({ type: 'setBreakpoints', stepIds: next });
      }
      return {
        breakpointsByCase: {
          ...state.breakpointsByCase,
          [caseRelPath]: next,
        },
      };
    });
  },

  addWatchExpression: (expr) => {
    const trimmed = expr.trim();
    if (!trimmed) return;
    set((state) =>
      state.watchExpressions.includes(trimmed)
        ? state
        : { watchExpressions: [...state.watchExpressions, trimmed] },
    );
  },

  removeWatchExpression: (expr) => {
    set((state) => ({
      watchExpressions: state.watchExpressions.filter((item) => item !== expr),
    }));
  },

  validateCurrentProject: async () => {
    const api = window.skena;
    const { project, selectedProfile } = get();
    if (!api || !project) return;
    try {
      const issues = await api.validateProject({
        projectDir: project.rootDir,
        profileName: selectedProfile,
      });
      set({ projectIssues: issues });
    } catch {
      // Ignore transient parse failures while user is typing.
    }
  },
  setShowWelcomeModal: (showWelcomeModal) => set({ showWelcomeModal }),
  setShowSettingsModal: (showSettingsModal) => set({ showSettingsModal }),
  setShowGitModal: (showGitModal) => set({ showGitModal }),
  setShowAiModal: (showAiModal) => set({ showAiModal }),
  setShowMobileModal: (showMobileModal) => set({ showMobileModal }),
  setShowDesktopModal: (showDesktopModal) => set({ showDesktopModal }),
  setShowSearchModal: (showSearchModal) => set({ showSearchModal }),
  setShowAnalyticsModal: (showAnalyticsModal) => set({ showAnalyticsModal }),
  setShowPluginsModal: (showPluginsModal) => set({ showPluginsModal }),
  openSearchModal: (initialQuery = '', mode = 'search') =>
    set({ showSearchModal: true, searchInitialQuery: initialQuery, searchMode: mode }),
  setRecorderModalMode: (recorderModalMode) =>
    set(
      recorderModalMode === null
        ? { recorderModalMode, repickTarget: null }
        : { recorderModalMode },
    ),
  openRepickModal: (objectId, onPick) =>
    set({ recorderModalMode: 'spy', repickTarget: { objectId, onPick } }),

  acceptHealing: async (suggestion) => {
    const api = window.skena;
    const project = get().project;
    if (!api || !project) return;
    const res = await api.applyHealingSuggestion({
      projectDir: project.rootDir,
      objectId: suggestion.objectId,
      healedType: suggestion.healedType,
      healedValue: suggestion.healedValue,
    });
    if (res.ok) {
      set((state) => ({
        healedSuggestions: state.healedSuggestions.filter((h) => h.id !== suggestion.id),
        statusMessage: `Updated ${suggestion.objectId} selector -> ${suggestion.healedType}:${suggestion.healedValue}`,
      }));
      await get().refreshProject();
    } else {
      set({ statusMessage: `Failed to apply healing: ${res.error}` });
    }
  },

  rejectHealing: (id) => {
    set((state) => ({
      healedSuggestions: state.healedSuggestions.filter((h) => h.id !== id),
    }));
  },

  startRun: async (suiteOverride) => {
    const api = window.skena;
    const { project, selectedSuite, selectedBrowser, selectedProfile, isHeaded } = get();
    const suiteRef = suiteOverride ?? selectedSuite;
    if (!api || !project || !suiteRef) {
      set({ statusMessage: 'Pilih Test Suite terlebih dahulu.' });
      return;
    }

    set({
      isRunning: true,
      isDebugMode: false,
      debugTargetCasePath: null,
      debugPaused: null,
      logs: [
        {
          timestamp: new Date().toLocaleTimeString(),
          level: 'info',
          text: `Starting suite "${suiteRef}" (${selectedBrowser} / ${selectedProfile})...`,
        },
      ],
      stepStatuses: [],
      bottomTab: 'steps',
    });

    const res = await api.startRun({
      projectDir: project.rootDir,
      suiteRef,
      targetType: 'suite',
      browser: selectedBrowser,
      profile: selectedProfile,
      headed: isHeaded,
      debug: false,
      startPaused: false,
    });
    if (!res.ok) {
      set((state) => ({
        isRunning: false,
        logs: [
          ...state.logs,
          { timestamp: new Date().toLocaleTimeString(), level: 'error', text: res.error },
        ],
      }));
    }
  },

  startCaseRun: async (caseRelPath, opts) => {
    const api = window.skena;
    const { project, selectedBrowser, selectedProfile, isHeaded, openTabs, breakpointsByCase } =
      get();
    if (!api || !project || !caseRelPath) return;

    const dirtyTab = openTabs.find((t) => t.relPath === caseRelPath && t.isDirty);
    if (dirtyTab) {
      await get().saveTab(caseRelPath);
    }

    const debug = Boolean(opts?.debug);
    const breakpoints = breakpointsByCase[caseRelPath] ?? [];
    const startPaused = debug ? (opts?.startPaused ?? breakpoints.length === 0) : false;
    const modeLabel = debug
      ? 'Debugging'
      : opts?.fromStepId
        ? `Running from ${opts.fromStepId}`
        : opts?.stepIds && opts.stepIds.length > 0
          ? `Running ${opts.stepIds.length} selected step(s)`
          : 'Running';

    const caseIssues = get().projectIssues.filter(
      (i) => i.file === caseRelPath && i.severity === 'error',
    );
    const preflightLogs: LogLine[] = caseIssues.map((issue) => ({
      timestamp: new Date().toLocaleTimeString(),
      level: 'warn',
      text: `⚠ Pre-flight [${issue.stepId ?? caseRelPath}]: ${issue.message}`,
    }));

    set({
      isRunning: true,
      isDebugMode: debug,
      debugTargetCasePath: debug ? caseRelPath : null,
      debugPaused: null,
      logs: [
        ...preflightLogs,
        {
          timestamp: new Date().toLocaleTimeString(),
          level: 'info',
          text: `${modeLabel} "${caseRelPath}" (${selectedBrowser} / ${selectedProfile})...`,
        },
      ],
      stepStatuses: [],
      bottomTab: debug ? 'variables' : 'steps',
    });

    const res = await api.startRun({
      projectDir: project.rootDir,
      suiteRef: caseRelPath,
      targetType: 'case',
      browser: selectedBrowser,
      profile: selectedProfile,
      headed: debug ? true : isHeaded,
      fromStepId: opts?.fromStepId,
      stepIds: opts?.stepIds,
      debug,
      breakpoints,
      startPaused,
    });

    if (!res.ok) {
      set((state) => ({
        isRunning: false,
        isDebugMode: false,
        debugTargetCasePath: null,
        debugPaused: null,
        logs: [
          ...state.logs,
          { timestamp: new Date().toLocaleTimeString(), level: 'error', text: res.error },
        ],
      }));
    }
  },

  debugPause: async () => {
    const api = window.skena;
    if (!api || !get().isRunning || !get().isDebugMode) return;
    await api.sendDebugCommand({ type: 'pause' });
  },

  debugResume: async () => {
    const api = window.skena;
    if (!api || !get().isRunning || !get().isDebugMode) return;
    await api.sendDebugCommand({ type: 'resume' });
  },

  debugStepOver: async () => {
    const api = window.skena;
    if (!api || !get().isRunning || !get().isDebugMode) return;
    await api.sendDebugCommand({ type: 'stepOver' });
  },

  stopRun: async () => {
    const api = window.skena;
    if (!api) return;
    await api.stopRun();
    set((state) => ({
      isRunning: false,
      isDebugMode: false,
      debugTargetCasePath: null,
      debugPaused: null,
      logs: [
        ...state.logs,
        {
          timestamp: new Date().toLocaleTimeString(),
          level: 'warn',
          text: 'Execution stopped by user.',
        },
      ],
    }));
  },

  handleRunnerEvent: (ev) => {
    const time = new Date(ev.timestamp).toLocaleTimeString();
    set((state) => {
      const logs = [...state.logs];
      const stepStatuses = [...state.stepStatuses];

      switch (ev.type) {
        case 'suite:start':
          logs.push({ timestamp: time, level: 'info', text: `▶ Suite: ${ev.suiteName}` });
          break;
        case 'suite:end':
          logs.push({
            timestamp: time,
            level: ev.status === 'passed' ? 'pass' : 'error',
            text: `■ Suite finished: ${ev.status.toUpperCase()} (${ev.durationMs}ms)`,
          });
          break;
        case 'case:start':
          logs.push({ timestamp: time, level: 'info', text: `  • Case: ${ev.caseName}` });
          break;
        case 'step:start':
          stepStatuses.push({
            caseId: ev.caseId,
            stepId: ev.stepId,
            keyword: ev.keyword,
            status: 'running',
          });
          break;
        case 'step:pass': {
          const idx = stepStatuses.findIndex(
            (s) => s.caseId === ev.caseId && s.stepId === ev.stepId && s.status === 'running',
          );
          if (idx >= 0) {
            stepStatuses[idx] = {
              ...stepStatuses[idx]!,
              status: 'passed',
              durationMs: ev.durationMs,
              message: ev.message,
            };
          }
          logs.push({
            timestamp: time,
            level: 'pass',
            text: `    ✓ ${ev.stepId} (${ev.durationMs}ms)${ev.message ? ` — ${ev.message}` : ''}`,
          });
          break;
        }
        case 'step:fail': {
          const idx = stepStatuses.findIndex(
            (s) => s.caseId === ev.caseId && s.stepId === ev.stepId && s.status === 'running',
          );
          if (idx >= 0) {
            stepStatuses[idx] = {
              ...stepStatuses[idx]!,
              status: 'failed',
              durationMs: ev.durationMs,
              message: ev.error,
            };
          }
          logs.push({ timestamp: time, level: 'error', text: `    ✗ ${ev.stepId}: ${ev.error}` });
          break;
        }
        case 'step:healed': {
          logs.push({
            timestamp: time,
            level: 'warn',
            text: `    ⚡ Self-Healed "${ev.objectId}": ${ev.originalType}:${ev.originalValue} → ${ev.healedType}:${ev.healedValue}`,
          });
          const suggestion: HealedSuggestion = {
            id: `${ev.objectId}-${ev.timestamp}`,
            objectId: ev.objectId,
            originalType: ev.originalType,
            originalValue: ev.originalValue,
            healedType: ev.healedType as SelectorType,
            healedValue: ev.healedValue,
            timestamp: ev.timestamp,
          };
          return {
            logs,
            stepStatuses,
            healedSuggestions: [...state.healedSuggestions, suggestion],
          };
        }
        case 'debug:paused':
          logs.push({
            timestamp: time,
            level: 'warn',
            text: `    ⏸ Paused at ${ev.stepId} (${ev.keyword}) [${ev.reason}]`,
          });
          return {
            logs,
            stepStatuses,
            bottomTab: 'variables',
            debugPaused: {
              caseId: ev.caseId,
              stepId: ev.stepId,
              stepIndex: ev.stepIndex,
              keyword: ev.keyword,
              reason: ev.reason,
              variables: ev.variables,
              profileVariables: ev.profileVariables,
            },
          };
        case 'debug:resumed':
          logs.push({
            timestamp: time,
            level: 'info',
            text: `    ▶ Resumed at ${ev.stepId} (${ev.mode})`,
          });
          return {
            logs,
            stepStatuses,
            debugPaused: null,
          };
        case 'log':
          logs.push({
            timestamp: time,
            level: ev.level === 'error' ? 'error' : ev.level === 'warn' ? 'warn' : 'info',
            text: ev.message,
          });
          break;
      }

      return { logs, stepStatuses };
    });
  },

  handleRunnerExit: async (payload) => {
    set({ isRunning: false, isDebugMode: false, debugTargetCasePath: null, debugPaused: null });
    await get().refreshProject();
    if (payload.htmlReportPath) {
      await get().openReportHtml(payload.htmlReportPath);
    }
  },
}));

import type { EngineEvent } from '@skena/core';
import type { BrowserType, SelectorType } from '@skena/schema';
import { create } from 'zustand';
import type {
  AppSettings,
  KeywordMeta,
  ProjectSummary,
  ReportEntry,
  RunnerExitPayload,
  TreeNode,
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
  logs: LogLine[];
  stepStatuses: StepStatusItem[];
  healedSuggestions: HealedSuggestion[];
  activeReportHtml: string | null;
  activeReportRelPath: string | null;
  bottomTab: 'console' | 'steps' | 'healing' | 'report';
  showWelcomeModal: boolean;
  showSettingsModal: boolean;
  showGitModal: boolean;
  showAiModal: boolean;
  showMobileModal: boolean;
  showDesktopModal: boolean;
  recorderModalMode: 'record' | 'spy' | null;
  statusMessage: string | null;

  init: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  openProject: (dir: string) => Promise<string | null>;
  createProject: (dir: string, name: string) => Promise<string | null>;
  refreshProject: () => Promise<void>;
  openFile: (relPath: string) => Promise<void>;
  updateTabContent: (relPath: string, content: string) => void;
  saveTab: (relPath: string) => Promise<void>;
  saveAllTabs: () => Promise<void>;
  closeTab: (relPath: string) => void;
  createItem: (
    kind: 'testCase' | 'object' | 'api' | 'suite' | 'profile',
    name: string,
  ) => Promise<void>;
  deleteFile: (relPath: string) => Promise<void>;
  deleteAllReports: () => Promise<void>;
  openReportHtml: (relPath: string) => Promise<void>;
  openActiveReportExternal: () => Promise<void>;
  setSelectedBrowser: (browser: BrowserType) => void;
  setSelectedProfile: (profile: string) => void;
  setSelectedSuite: (suite: string) => void;
  setIsHeaded: (isHeaded: boolean) => void;
  setBottomTab: (tab: 'console' | 'steps' | 'healing' | 'report') => void;
  setShowWelcomeModal: (show: boolean) => void;
  setShowSettingsModal: (show: boolean) => void;
  setShowGitModal: (show: boolean) => void;
  setShowAiModal: (show: boolean) => void;
  setShowMobileModal: (show: boolean) => void;
  setShowDesktopModal: (show: boolean) => void;
  setRecorderModalMode: (mode: 'record' | 'spy' | null) => void;
  acceptHealing: (suggestion: HealedSuggestion) => Promise<void>;
  rejectHealing: (id: string) => void;
  startRun: (suiteOverride?: string) => Promise<void>;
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
    selfHealingEnabled: true,
    telemetryEnabled: false,
    aiProvider: 'ollama',
    aiBaseUrl: 'http://127.0.0.1:11434/v1',
    aiModel: 'qwen2.5-coder:7b',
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
  recorderModalMode: null,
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

  openProject: async (dir) => {
    const api = window.skena;
    if (!api) return 'Bridge unavailable';
    const res = await api.openProject({ projectDir: dir });
    if (!res.ok) return res.error;

    const [settings, reports] = await Promise.all([
      api.getSettings(),
      api.listReports(res.project.rootDir),
    ]);

    set({
      project: res.project,
      settings,
      reports,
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
      const reports = await api.listReports(res.project.rootDir);
      const state = get();
      const existingFiles = collectFilePaths(res.project.tree);
      const nextTabs = state.openTabs.filter((tab) => existingFiles.has(tab.relPath));
      const nextActiveTab =
        state.activeTabPath && existingFiles.has(state.activeTabPath)
          ? state.activeTabPath
          : (nextTabs[nextTabs.length - 1]?.relPath ?? null);
      const nextSuite = res.project.testSuites.includes(state.selectedSuite)
        ? state.selectedSuite
        : (res.project.testSuites[0] ?? '');
      const nextProfile = res.project.profiles.includes(state.selectedProfile)
        ? state.selectedProfile
        : (res.project.profiles[0] ?? res.project.config.defaultProfile);
      const reportStillExists =
        state.activeReportRelPath !== null &&
        reports.some((r) => r.relPath === state.activeReportRelPath);

      set({
        project: res.project,
        reports,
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

    const res = await api.readFile({ projectDir: project.rootDir, relPath });
    if (!res.ok) {
      set({ statusMessage: `Failed to open ${relPath}: ${res.error}` });
      return;
    }

    const name = relPath.split('/').pop() ?? relPath;
    set((state) => ({
      openTabs: [...state.openTabs, { relPath, name, content: res.data ?? '', isDirty: false }],
      activeTabPath: relPath,
    }));
  },

  updateTabContent: (relPath, content) => {
    set((state) => ({
      openTabs: state.openTabs.map((tab) =>
        tab.relPath === relPath ? { ...tab, content, isDirty: true } : tab,
      ),
    }));
  },

  saveTab: async (relPath) => {
    const api = window.skena;
    const project = get().project;
    const tab = get().openTabs.find((t) => t.relPath === relPath);
    if (!api || !project || !tab) return;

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
      if (kind === 'suite') {
        set({ selectedSuite: res.data });
      }
      await get().openFile(res.data);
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
  setSelectedProfile: (selectedProfile) => set({ selectedProfile }),
  setSelectedSuite: (selectedSuite) => set({ selectedSuite }),
  setIsHeaded: (isHeaded) => set({ isHeaded }),
  setBottomTab: (bottomTab) => set({ bottomTab }),
  setShowWelcomeModal: (showWelcomeModal) => set({ showWelcomeModal }),
  setShowSettingsModal: (showSettingsModal) => set({ showSettingsModal }),
  setShowGitModal: (showGitModal) => set({ showGitModal }),
  setShowAiModal: (showAiModal) => set({ showAiModal }),
  setShowMobileModal: (showMobileModal) => set({ showMobileModal }),
  setShowDesktopModal: (showDesktopModal) => set({ showDesktopModal }),
  setRecorderModalMode: (recorderModalMode) => set({ recorderModalMode }),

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
      browser: selectedBrowser,
      profile: selectedProfile,
      headed: isHeaded,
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

  stopRun: async () => {
    const api = window.skena;
    if (!api) return;
    await api.stopRun();
    set((state) => ({
      isRunning: false,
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
    set({ isRunning: false });
    await get().refreshProject();
    if (payload.htmlReportPath) {
      await get().openReportHtml(payload.htmlReportPath);
    }
  },
}));

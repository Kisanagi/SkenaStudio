import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useEffect } from 'react';
import { AiGenerateModal } from './components/AiGenerateModal.js';
import { AnalyticsModal } from './components/AnalyticsModal.js';
import { BottomPanel } from './components/BottomPanel.js';
import { DesktopModal } from './components/DesktopModal.js';
import { EditorPane } from './components/EditorPane.js';
import { GitModal } from './components/GitModal.js';
import { MobileModal } from './components/MobileModal.js';
import { PluginManagerModal } from './components/PluginManagerModal.js';
import { ProjectExplorer } from './components/ProjectExplorer.js';
import { RecorderModal } from './components/RecorderModal.js';
import { SearchModal } from './components/SearchModal.js';
import { SettingsModal } from './components/SettingsModal.js';
import { TopToolbar } from './components/TopToolbar.js';
import { WelcomeModal } from './components/WelcomeModal.js';
import { useClickRippleEffect } from './lib/useClickRipple.js';
import { usePanelLayout } from './lib/usePanelLayout.js';
import { useIdeStore } from './store/useIdeStore.js';

export function App() {
  const {
    init,
    project,
    isProjectTrusted,
    setCurrentProjectTrust,
    showWelcomeModal,
    showSettingsModal,
    showGitModal,
    showAiModal,
    showMobileModal,
    showDesktopModal,
    showSearchModal,
    showAnalyticsModal,
    showPluginsModal,
    recorderModalMode,
    activeTabPath,
    saveTab,
    undoTab,
    redoTab,
    openSearchModal,
    refreshProject,
    handleRunnerEvent,
    handleRunnerExit,
  } = useIdeStore();

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    const api = window.skena;
    if (!api) return;
    const unsubEvent = api.onRunnerEvent(handleRunnerEvent);
    const unsubExit = api.onRunnerExit((payload) => {
      void handleRunnerExit(payload);
    });
    const unsubWatch = api.onProjectChanged(() => {
      void refreshProject();
    });
    const unsubMenu = api.onMenuAction((action) => {
      const state = useIdeStore.getState();
      switch (action) {
        case 'file:openProject':
          state.setShowWelcomeModal(true);
          break;
        case 'file:newTestCase':
          void state.createItem('testCase', `New Case ${Date.now().toString().slice(-4)}`);
          break;
        case 'file:newObject':
          void state.createItem('object', `obj-${Date.now().toString().slice(-4)}`);
          break;
        case 'file:newApi':
          void state.createItem('api', `request-${Date.now().toString().slice(-4)}`);
          break;
        case 'file:newSuite':
          void state.createItem('suite', `New Suite ${Date.now().toString().slice(-4)}`);
          break;
        case 'file:newCollection':
          void state.createItem('collection', `New Collection ${Date.now().toString().slice(-4)}`);
          break;
        case 'file:newDataFile':
          void state.createItem('dataFile', `data-${Date.now().toString().slice(-4)}`);
          break;
        case 'file:newProfile':
          void state.createItem('profile', `env-${Date.now().toString().slice(-4)}`);
          break;
        case 'file:newKeyword':
          void state.createItem('keyword', `helper-${Date.now().toString().slice(-4)}`);
          break;
        case 'file:newListener':
          void state.createItem('listener', `hooks-${Date.now().toString().slice(-4)}`);
          break;
        case 'file:save':
          if (state.activeTabPath) void state.saveTab(state.activeTabPath);
          break;
        case 'file:saveAll':
          void state.saveAllTabs();
          break;
        case 'file:closeTab':
          if (state.activeTabPath) state.closeTab(state.activeTabPath);
          break;
        case 'file:refresh':
          void state.refreshProject();
          break;
        case 'file:settings':
          state.setShowSettingsModal(true);
          break;
        case 'edit:find':
          if (state.project) state.openSearchModal('', 'search');
          break;
        case 'edit:undo':
          if (state.activeTabPath) state.undoTab(state.activeTabPath);
          break;
        case 'edit:redo':
          if (state.activeTabPath) state.redoTab(state.activeTabPath);
          break;
        case 'run:start':
          if (!state.isRunning) void state.startRun();
          break;
        case 'run:startCase':
          if (!state.isRunning && state.activeTabPath?.endsWith('.tc.json')) {
            void state.startCaseRun(state.activeTabPath);
          }
          break;
        case 'run:debugCase':
          if (!state.isRunning && state.activeTabPath?.endsWith('.tc.json')) {
            void state.startCaseRun(state.activeTabPath, { debug: true });
          }
          break;
        case 'run:debugPause':
          void state.debugPause();
          break;
        case 'run:debugResume':
          void state.debugResume();
          break;
        case 'run:debugStepOver':
          void state.debugStepOver();
          break;
        case 'run:stop':
          if (state.isRunning) void state.stopRun();
          break;
        case 'tools:recorder':
          if (state.project) state.setRecorderModalMode('record');
          break;
        case 'tools:spy':
          if (state.project) state.setRecorderModalMode('spy');
          break;
        case 'tools:ai':
          if (state.project) state.setShowAiModal(true);
          break;
        case 'tools:mobile':
          if (state.project) state.setShowMobileModal(true);
          break;
        case 'tools:desktop':
          if (state.project) state.setShowDesktopModal(true);
          break;
        case 'tools:analytics':
          if (state.project) state.setShowAnalyticsModal(true);
          break;
        case 'tools:plugins':
          if (state.project) state.setShowPluginsModal(true);
          break;
        case 'tools:git':
          if (state.project) state.setShowGitModal(true);
          break;
      }
    });
    return () => {
      unsubEvent();
      unsubExit();
      unsubWatch();
      unsubMenu();
    };
  }, [handleRunnerEvent, handleRunnerExit, refreshProject]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const s = useIdeStore.getState();
        if (s.showSearchModal) s.setShowSearchModal(false);
        else if (s.showSettingsModal) s.setShowSettingsModal(false);
        else if (s.showGitModal) s.setShowGitModal(false);
        else if (s.showAiModal) s.setShowAiModal(false);
        else if (s.showMobileModal) s.setShowMobileModal(false);
        else if (s.showDesktopModal) s.setShowDesktopModal(false);
        else if (s.showAnalyticsModal) s.setShowAnalyticsModal(false);
        else if (s.showPluginsModal) s.setShowPluginsModal(false);
        else if (s.recorderModalMode) s.setRecorderModalMode(null);
        else if (s.showWelcomeModal && s.project) s.setShowWelcomeModal(false);
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 's' && activeTabPath) {
        e.preventDefault();
        void saveTab(activeTabPath);
        return;
      }
      if (key === 'f' && e.shiftKey) {
        e.preventDefault();
        openSearchModal('', 'search');
        return;
      }
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          Boolean(target.closest('.monaco-editor')));
      if (!inEditable && activeTabPath) {
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          undoTab(activeTabPath);
        } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault();
          redoTab(activeTabPath);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTabPath, saveTab, undoTab, redoTab, openSearchModal]);

  const trusted = isProjectTrusted();
  const hasTrustBanner = Boolean(project && !trusted);

  useClickRippleEffect();
  const {
    layout,
    activeResizer,
    effectiveSidebarWidth,
    effectiveBottomHeight,
    startSidebarResize,
    startBottomResize,
    toggleSidebarCollapsed,
    resetSidebarWidth,
    toggleBottomCollapsed,
    expandBottomPanel,
    toggleBottomMaximized,
    resetBottomHeight,
  } = usePanelLayout(hasTrustBanner);

  return (
    <div className="ide-shell">
      <TopToolbar />
      {hasTrustBanner && (
        <div className="trust-banner">
          <span className="row">
            <ShieldAlert size={15} color="var(--warning)" />
            <span>
              <strong>Mode Terbatas (Workspace Trust):</strong> Proyek ini belum ditandai tepercaya.
              Eksekusi test, Script/Plugin TypeScript, Desktop inspect, dan Git commit
              dinonaktifkan.
            </span>
          </span>
          <button
            className="btn btn-primary"
            style={{ padding: '3px 10px' }}
            onClick={() => void setCurrentProjectTrust(true)}
          >
            <ShieldCheck size={13} /> Trust Project
          </button>
        </div>
      )}
      <div className="ide-body">
        <div className="sidebar-shell" style={{ width: effectiveSidebarWidth }}>
          <ProjectExplorer
            collapsed={layout.sidebarCollapsed}
            onToggleCollapse={toggleSidebarCollapsed}
          />
        </div>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Ubah lebar Explorer (klik ganda untuk reset)"
          title="Seret untuk mengubah lebar Explorer • Klik ganda untuk reset"
          className={`resize-handle resize-handle-vertical ${activeResizer === 'sidebar' ? 'active' : ''}`}
          onPointerDown={startSidebarResize}
          onDoubleClick={resetSidebarWidth}
        />
        <EditorPane />
      </div>
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Ubah tinggi panel Konsol (klik ganda untuk reset)"
        title="Seret untuk mengubah tinggi panel bawah • Klik ganda untuk reset"
        className={`resize-handle resize-handle-horizontal ${activeResizer === 'bottom' ? 'active' : ''}`}
        onPointerDown={startBottomResize}
        onDoubleClick={resetBottomHeight}
      />
      <div className="bottom-panel-shell" style={{ height: effectiveBottomHeight }}>
        <BottomPanel
          collapsed={layout.bottomCollapsed}
          maximized={layout.bottomMaximized}
          onToggleCollapse={toggleBottomCollapsed}
          onExpand={expandBottomPanel}
          onToggleMaximize={toggleBottomMaximized}
        />
      </div>
      {showWelcomeModal && <WelcomeModal />}
      {showSettingsModal && <SettingsModal />}
      {showGitModal && <GitModal />}
      {showAiModal && <AiGenerateModal />}
      {showMobileModal && <MobileModal />}
      {showDesktopModal && <DesktopModal />}
      {showSearchModal && <SearchModal />}
      {showAnalyticsModal && <AnalyticsModal />}
      {showPluginsModal && <PluginManagerModal />}
      {recorderModalMode && <RecorderModal />}
    </div>
  );
}

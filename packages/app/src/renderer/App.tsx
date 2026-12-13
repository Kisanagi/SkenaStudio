import { useEffect } from 'react';
import { AiGenerateModal } from './components/AiGenerateModal.js';
import { BottomPanel } from './components/BottomPanel.js';
import { DesktopModal } from './components/DesktopModal.js';
import { EditorPane } from './components/EditorPane.js';
import { GitModal } from './components/GitModal.js';
import { MobileModal } from './components/MobileModal.js';
import { ProjectExplorer } from './components/ProjectExplorer.js';
import { RecorderModal } from './components/RecorderModal.js';
import { SettingsModal } from './components/SettingsModal.js';
import { TopToolbar } from './components/TopToolbar.js';
import { WelcomeModal } from './components/WelcomeModal.js';
import { useIdeStore } from './store/useIdeStore.js';

export function App() {
  const {
    init,
    showWelcomeModal,
    showSettingsModal,
    showGitModal,
    showAiModal,
    showMobileModal,
    showDesktopModal,
    recorderModalMode,
    activeTabPath,
    saveTab,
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
        case 'file:newProfile':
          void state.createItem('profile', `env-${Date.now().toString().slice(-4)}`);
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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && activeTabPath) {
        e.preventDefault();
        void saveTab(activeTabPath);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTabPath, saveTab]);

  return (
    <div className="ide-shell">
      <TopToolbar />
      <div className="ide-body">
        <ProjectExplorer />
        <EditorPane />
      </div>
      <BottomPanel />
      {showWelcomeModal && <WelcomeModal />}
      {showSettingsModal && <SettingsModal />}
      {showGitModal && <GitModal />}
      {showAiModal && <AiGenerateModal />}
      {showMobileModal && <MobileModal />}
      {showDesktopModal && <DesktopModal />}
      {recorderModalMode && <RecorderModal />}
    </div>
  );
}

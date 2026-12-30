import type { BrowserType } from '@skena/schema';
import {
  BarChart3,
  Blocks,
  Check,
  CircleDot,
  Cpu,
  Crosshair,
  FolderOpen,
  GitBranch,
  Monitor,
  Pause,
  Play,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Square,
  StepForward,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { t } from '../lib/i18n.js';
import { useIdeStore } from '../store/useIdeStore.js';
import { SkenaLogo } from './SkenaLogo.js';

export function TopToolbar() {
  const {
    settings,
    project,
    selectedBrowser,
    selectedProfile,
    selectedSuite,
    isHeaded,
    isRunning,
    isDebugMode,
    debugPaused,
    setSelectedBrowser,
    setSelectedProfile,
    setSelectedSuite,
    setIsHeaded,
    setShowWelcomeModal,
    setShowSettingsModal,
    setShowGitModal,
    setShowAiModal,
    setShowMobileModal,
    setShowDesktopModal,
    setShowAnalyticsModal,
    setShowPluginsModal,
    setRecorderModalMode,
    deleteFile,
    startRun,
    debugPause,
    debugResume,
    debugStepOver,
    stopRun,
    isProjectTrusted,
    setCurrentProjectTrust,
  } = useIdeStore();
  const lang = settings.language;
  const [confirmDeleteSuite, setConfirmDeleteSuite] = useState(false);
  const trusted = isProjectTrusted();

  useEffect(() => {
    setConfirmDeleteSuite(false);
  }, [selectedSuite]);

  return (
    <header className="topbar">
      <div className="topbar-group">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <SkenaLogo size={24} />
          <strong style={{ fontSize: 14, letterSpacing: '-0.01em' }}>Skena</strong>
        </span>
        <button className="btn" onClick={() => setShowWelcomeModal(true)}>
          <FolderOpen size={14} />
          {project ? project.config.name : t(lang, 'openProject')}
        </button>
        {project && (
          <button
            className="btn"
            title={
              trusted
                ? 'Workspace Trusted (klik untuk kembali ke Mode Terbatas)'
                : 'Mode Terbatas: klik untuk Trust Project'
            }
            style={{
              borderColor: trusted ? 'var(--success)' : 'var(--warning)',
              color: trusted ? 'var(--success)' : 'var(--warning)',
            }}
            onClick={() => void setCurrentProjectTrust(!trusted)}
          >
            {trusted ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}
            {trusted ? 'Trusted' : 'Restricted'}
          </button>
        )}
      </div>

      {project && (
        <div className="topbar-group">
          <select
            aria-label="Test Suite"
            value={selectedSuite}
            onChange={(e) => setSelectedSuite(e.target.value)}
            disabled={isRunning}
          >
            {project.testSuites.length === 0 && project.testSuiteCollections.length === 0 && (
              <option value="">No suites</option>
            )}
            {project.testSuites.map((suite) => (
              <option key={suite} value={suite}>
                {suite}
              </option>
            ))}
            {project.testSuiteCollections.map((col) => (
              <option key={col} value={col}>
                [Collection] {col}
              </option>
            ))}
          </select>

          {selectedSuite &&
            (confirmDeleteSuite ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                <button
                  className="btn-icon"
                  title={`Konfirmasi hapus ${selectedSuite}`}
                  style={{ color: 'var(--danger)' }}
                  disabled={isRunning}
                  onClick={() => {
                    setConfirmDeleteSuite(false);
                    void deleteFile(selectedSuite);
                  }}
                >
                  <Check size={14} />
                </button>
                <button
                  className="btn-icon"
                  title="Batal"
                  onClick={() => setConfirmDeleteSuite(false)}
                >
                  <X size={14} />
                </button>
              </span>
            ) : (
              <button
                className="btn-icon"
                title={`Hapus Test Suite (${selectedSuite})`}
                disabled={isRunning}
                onClick={() => setConfirmDeleteSuite(true)}
              >
                <Trash2 size={14} />
              </button>
            ))}

          <select
            aria-label="Browser"
            value={selectedBrowser}
            onChange={(e) => setSelectedBrowser(e.target.value as BrowserType)}
            disabled={isRunning}
          >
            <option value="chromium">Chromium</option>
            <option value="firefox">Firefox</option>
            <option value="webkit">WebKit</option>
          </select>

          <select
            aria-label="Profile"
            value={selectedProfile}
            onChange={(e) => setSelectedProfile(e.target.value)}
            disabled={isRunning}
          >
            {project.profiles.map((p) => (
              <option key={p} value={p}>
                Profile: {p}
              </option>
            ))}
          </select>

          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={isHeaded}
              onChange={(e) => setIsHeaded(e.target.checked)}
              disabled={isRunning}
            />
            Headed
          </label>

          {!isRunning ? (
            <button
              className="btn btn-primary"
              onClick={() => void startRun()}
              disabled={!selectedSuite || !trusted}
              title={!trusted ? 'Klik "Trust Project" terlebih dahulu' : undefined}
            >
              <Play size={14} /> {t(lang, 'run')}
            </button>
          ) : (
            <>
              {isDebugMode &&
                (!debugPaused ? (
                  <button className="btn" title="Pause (F6)" onClick={() => void debugPause()}>
                    <Pause size={13} /> {t(lang, 'pause')}
                  </button>
                ) : (
                  <>
                    <button
                      className="btn btn-primary"
                      title="Continue (F8)"
                      onClick={() => void debugResume()}
                    >
                      <Play size={13} /> {t(lang, 'resume')}
                    </button>
                    <button
                      className="btn"
                      title="Step Over (F10)"
                      onClick={() => void debugStepOver()}
                    >
                      <StepForward size={13} /> {t(lang, 'stepOver')}
                    </button>
                  </>
                ))}
              <button className="btn btn-danger" onClick={() => void stopRun()}>
                <Square size={14} /> {t(lang, 'stop')}
              </button>
            </>
          )}

          <button
            className="btn"
            title="Record Web Test"
            disabled={isRunning}
            onClick={() => setRecorderModalMode('record')}
          >
            <CircleDot size={14} color="#ef4444" /> {t(lang, 'record')}
          </button>

          <button
            className="btn"
            title="Spy Web Element"
            disabled={isRunning}
            onClick={() => setRecorderModalMode('spy')}
          >
            <Crosshair size={14} /> {t(lang, 'spy')}
          </button>

          <button
            className="btn"
            title="Generate Test Case with AI"
            disabled={isRunning}
            onClick={() => setShowAiModal(true)}
          >
            <Cpu size={14} /> {t(lang, 'ai')}
          </button>

          <button
            className="btn"
            title="Mobile Device Manager & Spy (Appium)"
            disabled={isRunning}
            onClick={() => setShowMobileModal(true)}
          >
            <Smartphone size={14} /> {t(lang, 'mobile')}
          </button>

          <button
            className="btn"
            title="Windows Desktop Inspector & Recorder (UIA)"
            disabled={isRunning}
            onClick={() => setShowDesktopModal(true)}
          >
            <Monitor size={14} /> {t(lang, 'desktop')}
          </button>
        </div>
      )}

      <div className="topbar-group">
        {project && (
          <>
            <button
              className="btn"
              title="Analytics & Flaky Test Dashboard"
              onClick={() => setShowAnalyticsModal(true)}
            >
              <BarChart3 size={14} /> Analytics
            </button>
            <button
              className="btn"
              title="Skena Plugins & Marketplace"
              onClick={() => setShowPluginsModal(true)}
            >
              <Blocks size={14} /> Plugins
            </button>
            <button
              className="btn"
              title="Git Source Control"
              onClick={() => setShowGitModal(true)}
            >
              <GitBranch size={14} /> {t(lang, 'git')}
            </button>
          </>
        )}
        <button
          className="btn-icon"
          aria-label={t(lang, 'settings')}
          title={t(lang, 'settings')}
          onClick={() => setShowSettingsModal(true)}
        >
          <Settings size={16} />
        </button>
      </div>
    </header>
  );
}

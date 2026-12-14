import {
  Bell,
  Cloud,
  Download,
  KeyRound,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AiProvider,
  BrowserInstallStatus,
  GridProvider,
  NotificationChannelType,
  TrackerProviderType,
} from '../../shared/ipc.js';
import { useIdeStore } from '../store/useIdeStore.js';

const DEFAULT_URLS: Record<AiProvider, string> = {
  ollama: 'http://127.0.0.1:11434/v1',
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
  anthropic: 'https://api.anthropic.com/v1',
  custom: 'http://127.0.0.1:11434/v1',
};

const DEFAULT_MODELS: Record<AiProvider, string> = {
  ollama: 'qwen2.5-coder:7b',
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
  anthropic: 'claude-3-5-sonnet-latest',
  custom: 'qwen2.5-coder:7b',
};

export function SettingsModal() {
  const { settings, updateSettings, setShowSettingsModal } = useIdeStore();
  const [activeTab, setActiveTab] = useState<'general' | 'grid' | 'integrations'>('general');

  const [theme, setTheme] = useState(settings.theme);
  const [language, setLanguage] = useState(settings.language);
  const [browserPath, setBrowserPath] = useState(settings.browserExecutablePath);
  const [selfHealingEnabled, setSelfHealingEnabled] = useState(settings.selfHealingEnabled);
  const [telemetryEnabled, setTelemetryEnabled] = useState(settings.telemetryEnabled);
  const [browserStatus, setBrowserStatus] = useState<BrowserInstallStatus | null>(null);
  const [isInstallingBrowser, setIsInstallingBrowser] = useState(false);
  const [browserProgress, setBrowserProgress] = useState<string | null>(null);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  const [aiProvider, setAiProvider] = useState<AiProvider>(settings.aiProvider);
  const [aiBaseUrl, setAiBaseUrl] = useState(settings.aiBaseUrl);
  const [aiModel, setAiModel] = useState(settings.aiModel);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);

  // Phase 16.1 Cloud Browser Grid
  const [gridEnabled, setGridEnabled] = useState(settings.gridEnabled);
  const [gridProvider, setGridProvider] = useState<GridProvider>(settings.gridProvider);
  const [gridWsEndpoint, setGridWsEndpoint] = useState(settings.gridWsEndpoint);
  const [gridUsername, setGridUsername] = useState(settings.gridUsername);
  const [gridKeyInput, setGridKeyInput] = useState('');
  const [hasGridKey, setHasGridKey] = useState(false);

  // Phase 16.3 Notifications
  const [notifyEnabled, setNotifyEnabled] = useState(settings.notifyEnabled);
  const [notifyChannel, setNotifyChannel] = useState<NotificationChannelType>(
    settings.notifyChannel,
  );
  const [notifyWebhookUrl, setNotifyWebhookUrl] = useState(settings.notifyWebhookUrl);
  const [notifyOnlyOnFailure, setNotifyOnlyOnFailure] = useState(settings.notifyOnlyOnFailure);
  const [notifyEmailFrom, setNotifyEmailFrom] = useState(settings.notifyEmailFrom);
  const [notifyEmailTo, setNotifyEmailTo] = useState(settings.notifyEmailTo);
  const [notifyKeyInput, setNotifyKeyInput] = useState('');
  const [hasNotifyKey, setHasNotifyKey] = useState(false);

  // Phase 16.2 Trackers
  const [trackerEnabled, setTrackerEnabled] = useState(settings.trackerEnabled);
  const [trackerProvider, setTrackerProvider] = useState<TrackerProviderType>(
    settings.trackerProvider,
  );
  const [trackerBaseUrl, setTrackerBaseUrl] = useState(settings.trackerBaseUrl);
  const [trackerUsername, setTrackerUsername] = useState(settings.trackerUsername);
  const [trackerProjectKey, setTrackerProjectKey] = useState(settings.trackerProjectKey);
  const [trackerTestRailRunId, setTrackerTestRailRunId] = useState(settings.trackerTestRailRunId);
  const [trackerTokenInput, setTrackerTokenInput] = useState('');
  const [hasTrackerToken, setHasTrackerToken] = useState(false);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    void window.skena?.hasAiApiKey(aiProvider).then(setHasStoredKey);
  }, [aiProvider]);

  useEffect(() => {
    void window.skena?.getBrowserStatus().then(setBrowserStatus);
    void window.skena?.hasIntegrationSecret('grid_access_key').then(setHasGridKey);
    void window.skena?.hasIntegrationSecret('notify_api_key').then(setHasNotifyKey);
    void window.skena?.hasIntegrationSecret('tracker_token').then(setHasTrackerToken);
    return window.skena?.onBrowserProgress((line) => setBrowserProgress(line));
  }, []);

  const handleInstallChromium = async () => {
    setIsInstallingBrowser(true);
    setBrowserProgress('Mengunduh Chromium Playwright…');
    try {
      const res = await window.skena?.installBrowser('chromium');
      if (res && !res.ok) setBrowserProgress(`Gagal: ${res.error}`);
      else setBrowserProgress('Chromium berhasil dipasang.');
      const next = await window.skena?.getBrowserStatus();
      if (next) setBrowserStatus(next);
    } finally {
      setIsInstallingBrowser(false);
    }
  };

  const handleCheckUpdates = async () => {
    const res = await window.skena?.checkForUpdates();
    if (res) setUpdateMsg(res.message);
  };

  const handleProviderChange = (next: AiProvider) => {
    setAiProvider(next);
    setAiBaseUrl(DEFAULT_URLS[next]);
    setAiModel(DEFAULT_MODELS[next]);
    setApiKeyInput('');
    setStatusMsg(null);
  };

  const handleDetectOllama = async () => {
    setStatusMsg(null);
    const res = await window.skena?.listOllamaModels(aiBaseUrl);
    if (!res) return;
    if (!res.ok) {
      setStatusMsg(res.error);
      return;
    }
    setOllamaModels(res.models);
    if (res.models.length > 0 && !res.models.includes(aiModel)) {
      setAiModel(res.models[0]!);
    }
    setStatusMsg(
      res.models.length > 0
        ? `Ditemukan ${res.models.length} model Ollama lokal.`
        : 'Ollama aktif, tetapi belum ada model terunduh. Jalankan: ollama pull qwen2.5-coder:7b',
    );
  };

  const handleClearKey = async () => {
    await window.skena?.clearAiApiKey(aiProvider);
    setHasStoredKey(false);
    setApiKeyInput('');
    setStatusMsg('API Key dihapus dari OS Keychain.');
  };

  const persistAllSettings = async () => {
    if (apiKeyInput.trim()) {
      const res = await window.skena?.setAiApiKey({
        provider: aiProvider,
        apiKey: apiKeyInput.trim(),
      });
      if (res && !res.ok) {
        setStatusMsg(`Gagal menyimpan API Key: ${res.error}`);
        return false;
      }
    }
    if (gridKeyInput.trim()) {
      await window.skena?.setIntegrationSecret({
        name: 'grid_access_key',
        value: gridKeyInput.trim(),
      });
      setHasGridKey(true);
    }
    if (notifyKeyInput.trim()) {
      await window.skena?.setIntegrationSecret({
        name: 'notify_api_key',
        value: notifyKeyInput.trim(),
      });
      setHasNotifyKey(true);
    }
    if (trackerTokenInput.trim()) {
      await window.skena?.setIntegrationSecret({
        name: 'tracker_token',
        value: trackerTokenInput.trim(),
      });
      setHasTrackerToken(true);
    }

    await updateSettings({
      theme,
      language,
      browserExecutablePath: browserPath,
      selfHealingEnabled,
      telemetryEnabled,
      aiProvider,
      aiBaseUrl: aiBaseUrl.trim() || DEFAULT_URLS[aiProvider],
      aiModel: aiModel.trim() || DEFAULT_MODELS[aiProvider],
      gridEnabled,
      gridProvider,
      gridWsEndpoint: gridWsEndpoint.trim(),
      gridUsername: gridUsername.trim(),
      notifyEnabled,
      notifyChannel,
      notifyWebhookUrl: notifyWebhookUrl.trim(),
      notifyOnlyOnFailure,
      notifyEmailFrom: notifyEmailFrom.trim(),
      notifyEmailTo: notifyEmailTo.trim(),
      trackerEnabled,
      trackerProvider,
      trackerBaseUrl: trackerBaseUrl.trim(),
      trackerUsername: trackerUsername.trim(),
      trackerProjectKey: trackerProjectKey.trim(),
      trackerTestRailRunId: trackerTestRailRunId.trim(),
    });
    return true;
  };

  const handleTestNotify = async () => {
    const saved = await persistAllSettings();
    if (!saved) return;
    setStatusMsg('Mengirim notifikasi percobaan…');
    const res = await window.skena?.testNotification();
    if (res) {
      setStatusMsg(res.ok ? `✓ ${res.data ?? 'Terkirim'}` : `✗ ${res.error}`);
    }
  };

  const handleSave = async () => {
    const ok = await persistAllSettings();
    if (ok) setShowSettingsModal(false);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ width: 650, maxHeight: '90vh', overflowY: 'auto' }}>
        <h2>Pengaturan Aplikasi</h2>

        <div
          style={{
            display: 'flex',
            gap: 6,
            marginBottom: 14,
            borderBottom: '1px solid var(--border)',
            paddingBottom: 8,
          }}
        >
          <button
            type="button"
            className={`btn ${activeTab === 'general' ? 'btn-primary' : ''}`}
            onClick={() => setActiveTab('general')}
          >
            <Settings size={13} /> Umum & AI
          </button>
          <button
            type="button"
            className={`btn ${activeTab === 'grid' ? 'btn-primary' : ''}`}
            onClick={() => setActiveTab('grid')}
          >
            <Cloud size={13} /> Cloud Grid
          </button>
          <button
            type="button"
            className={`btn ${activeTab === 'integrations' ? 'btn-primary' : ''}`}
            onClick={() => setActiveTab('integrations')}
          >
            <Bell size={13} /> Notifikasi & Tracker
          </button>
        </div>

        {activeTab === 'general' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="field">
                <label>Tema</label>
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as 'dark' | 'light')}
                >
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                </select>
              </div>

              <div className="field">
                <label>Bahasa</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'id' | 'en')}
                >
                  <option value="id">Bahasa Indonesia</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label>Path Browser Kustom (opsional)</label>
              <input
                value={browserPath}
                placeholder="Kosongkan untuk Playwright default"
                onChange={(e) => setBrowserPath(e.target.value)}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <input
                type="checkbox"
                checked={selfHealingEnabled}
                onChange={(e) => setSelfHealingEnabled(e.target.checked)}
              />
              Aktifkan Self-Healing Selector otomatis saat runtime (100% lokal, tanpa AI)
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <input
                type="checkbox"
                checked={telemetryEnabled}
                onChange={(e) => setTelemetryEnabled(e.target.checked)}
              />
              Kirim laporan crash anonim (Opt-in, default nonaktif)
            </label>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, marginBottom: 12 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 12 }}>
                  <strong>Browser Playwright:</strong>{' '}
                  <span
                    className={`badge ${browserStatus?.chromiumInstalled ? 'passed' : 'failed'}`}
                  >
                    Chromium {browserStatus?.chromiumInstalled ? 'Terpasang' : 'Belum ada'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn"
                    disabled={isInstallingBrowser}
                    onClick={() => void handleInstallChromium()}
                  >
                    <Download size={13} /> {isInstallingBrowser ? 'Mengunduh…' : 'Unduh Chromium'}
                  </button>
                  <button type="button" className="btn" onClick={() => void handleCheckUpdates()}>
                    Cek Update
                  </button>
                </div>
              </div>
              {browserProgress && (
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {browserProgress}
                </div>
              )}
              {updateMsg && (
                <div style={{ fontSize: 11, color: 'var(--accent)', marginTop: 4 }}>
                  {updateMsg}
                </div>
              )}
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <strong style={{ display: 'block', marginBottom: 8 }}>
                AI Test Generator (Ollama Lokal / BYOK)
              </strong>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="field">
                  <label>Provider LLM</label>
                  <select
                    value={aiProvider}
                    onChange={(e) => handleProviderChange(e.target.value as AiProvider)}
                  >
                    <option value="ollama">Ollama (Lokal — Gratis, tanpa API Key)</option>
                    <option value="openai">OpenAI (BYOK)</option>
                    <option value="gemini">Google Gemini (BYOK)</option>
                    <option value="anthropic">Anthropic Claude (BYOK)</option>
                    <option value="custom">Custom OpenAI-Compatible</option>
                  </select>
                </div>

                <div className="field">
                  <label>Model</label>
                  {ollamaModels.length > 0 && aiProvider === 'ollama' ? (
                    <select value={aiModel} onChange={(e) => setAiModel(e.target.value)}>
                      {ollamaModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input value={aiModel} onChange={(e) => setAiModel(e.target.value)} />
                  )}
                </div>
              </div>

              <div className="field">
                <label>Base URL</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    value={aiBaseUrl}
                    onChange={(e) => setAiBaseUrl(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  {aiProvider === 'ollama' && (
                    <button type="button" className="btn" onClick={() => void handleDetectOllama()}>
                      <RefreshCw size={13} /> Deteksi Model
                    </button>
                  )}
                </div>
              </div>

              {aiProvider === 'ollama' ? (
                <div
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    padding: 10,
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    marginBottom: 10,
                    lineHeight: 1.5,
                  }}
                >
                  <strong style={{ color: 'var(--text-primary)' }}>
                    Panduan Ukuran Model Ollama:
                  </strong>
                  <div>
                    • <strong>3B (Minimal, RAM 8 GB):</strong>{' '}
                    <code>ollama pull qwen2.5-coder:3b</code>
                  </div>
                  <div>
                    • <strong>7B–8B (Disarankan, RAM 16 GB):</strong>{' '}
                    <code>ollama pull qwen2.5-coder:7b</code>
                  </div>
                  <div>
                    • <strong>14B+ (Optimal, RAM 24 GB+):</strong>{' '}
                    <code>ollama pull qwen2.5-coder:14b</code>
                  </div>
                </div>
              ) : (
                <div className="field">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <KeyRound size={13} /> API Key ({aiProvider.toUpperCase()})
                    {hasStoredKey && (
                      <span className="badge passed" style={{ display: 'inline-flex', gap: 4 }}>
                        <ShieldCheck size={12} /> Tersimpan aman di OS Keychain
                      </span>
                    )}
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="password"
                      value={apiKeyInput}
                      placeholder={
                        hasStoredKey ? '•••••••• (isi untuk mengganti)' : 'Masukkan API Key Anda...'
                      }
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    {hasStoredKey && (
                      <button type="button" className="btn" onClick={() => void handleClearKey()}>
                        <Trash2 size={13} /> Hapus
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'grid' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={gridEnabled}
                onChange={(e) => setGridEnabled(e.target.checked)}
              />
              <strong>Jalankan Web Test di Remote Browser Grid / Cloud Device Farm</strong>
            </label>

            <div className="field">
              <label>Provider Cloud / Grid</label>
              <select
                value={gridProvider}
                onChange={(e) => setGridProvider(e.target.value as GridProvider)}
              >
                <option value="playwright-grid">Playwright Remote Server (ws://...)</option>
                <option value="cdp">Chrome DevTools Protocol (CDP)</option>
                <option value="browserstack">BrowserStack Automate</option>
                <option value="lambdatest">LambdaTest Cloud</option>
                <option value="saucelabs">Sauce Labs Cloud</option>
              </select>
            </div>

            <div className="field">
              <label>WebSocket / CDP Endpoint URL (opsional untuk BrowserStack/LambdaTest)</label>
              <input
                value={gridWsEndpoint}
                placeholder="ws://127.0.0.1:3000/ atau http://127.0.0.1:9222"
                onChange={(e) => setGridWsEndpoint(e.target.value)}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field">
                <label>Cloud Username</label>
                <input
                  value={gridUsername}
                  placeholder="username"
                  onChange={(e) => setGridUsername(e.target.value)}
                />
              </div>
              <div className="field">
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  Access Key {hasGridKey && <span className="badge passed">Tersimpan</span>}
                </label>
                <input
                  type="password"
                  value={gridKeyInput}
                  placeholder={hasGridKey ? '•••••••• (isi untuk mengganti)' : 'Access Key'}
                  onChange={(e) => setGridKeyInput(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'integrations' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <strong style={{ display: 'block', marginBottom: 8 }}>
                Notifikasi Otomatis Pasca Eksekusi (Slack / Teams / Discord / Email)
              </strong>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={notifyEnabled}
                  onChange={(e) => setNotifyEnabled(e.target.checked)}
                />
                Kirim notifikasi otomatis setelah eksekusi selesai
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={notifyOnlyOnFailure}
                  onChange={(e) => setNotifyOnlyOnFailure(e.target.checked)}
                />
                Hanya kirim jika ada Test Case yang GAGAL
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 8 }}>
                <div className="field">
                  <label>Channel</label>
                  <select
                    value={notifyChannel}
                    onChange={(e) => setNotifyChannel(e.target.value as NotificationChannelType)}
                  >
                    <option value="slack">Slack Webhook</option>
                    <option value="teams">Microsoft Teams</option>
                    <option value="discord">Discord Webhook</option>
                    <option value="email">Email Webhook / API</option>
                  </select>
                </div>
                <div className="field">
                  <label>Webhook / Relay URL</label>
                  <input
                    value={notifyWebhookUrl}
                    placeholder="https://hooks.slack.com/services/..."
                    onChange={(e) => setNotifyWebhookUrl(e.target.value)}
                  />
                </div>
              </div>

              {notifyChannel === 'email' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                  <div className="field">
                    <label>From</label>
                    <input
                      value={notifyEmailFrom}
                      placeholder="qa@company.com"
                      onChange={(e) => setNotifyEmailFrom(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>To (pisah koma)</label>
                    <input
                      value={notifyEmailTo}
                      placeholder="lead@company.com"
                      onChange={(e) => setNotifyEmailTo(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Bearer API Key {hasNotifyKey && '(OK)'}</label>
                    <input
                      type="password"
                      value={notifyKeyInput}
                      placeholder="opsional"
                      onChange={(e) => setNotifyKeyInput(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <button type="button" className="btn" onClick={() => void handleTestNotify()}>
                <Send size={12} /> Test Kirim Notifikasi
              </button>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <strong style={{ display: 'block', marginBottom: 8 }}>
                Issue Tracker & Test Management (Jira / TestRail / Xray / Azure DevOps)
              </strong>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={trackerEnabled}
                  onChange={(e) => setTrackerEnabled(e.target.checked)}
                />
                Aktifkan integrasi tracker (kirim bug/hasil lewat Analytics Dashboard)
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 8 }}>
                <div className="field">
                  <label>Provider</label>
                  <select
                    value={trackerProvider}
                    onChange={(e) => setTrackerProvider(e.target.value as TrackerProviderType)}
                  >
                    <option value="jira">Jira Cloud / Server</option>
                    <option value="testrail">TestRail</option>
                    <option value="xray">Xray (JUnit Import)</option>
                    <option value="azure-devops">Azure DevOps</option>
                  </select>
                </div>
                <div className="field">
                  <label>Base URL</label>
                  <input
                    value={trackerBaseUrl}
                    placeholder="https://your-org.atlassian.net"
                    onChange={(e) => setTrackerBaseUrl(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <div className="field">
                  <label>Email / Username</label>
                  <input
                    value={trackerUsername}
                    placeholder="qa@company.com"
                    onChange={(e) => setTrackerUsername(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Project Key / Azure Project</label>
                  <input
                    value={trackerProjectKey}
                    placeholder="QA"
                    onChange={(e) => setTrackerProjectKey(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>API Token {hasTrackerToken && '(Tersimpan)'}</label>
                  <input
                    type="password"
                    value={trackerTokenInput}
                    placeholder={hasTrackerToken ? '••••••••' : 'API Token / PAT'}
                    onChange={(e) => setTrackerTokenInput(e.target.value)}
                  />
                </div>
              </div>

              {trackerProvider === 'testrail' && (
                <div className="field">
                  <label>TestRail Run ID</label>
                  <input
                    value={trackerTestRailRunId}
                    placeholder="123"
                    onChange={(e) => setTrackerTestRailRunId(e.target.value)}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {statusMsg && (
          <div style={{ fontSize: 12, color: 'var(--accent)', marginTop: 10 }}>{statusMsg}</div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
          <button className="btn" onClick={() => setShowSettingsModal(false)}>
            Batal
          </button>
          <button className="btn btn-primary" onClick={() => void handleSave()}>
            Simpan
          </button>
        </div>
      </div>
    </div>
  );
}

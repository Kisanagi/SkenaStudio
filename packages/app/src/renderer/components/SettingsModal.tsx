import { Download, KeyRound, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AiProvider, BrowserInstallStatus } from '../../shared/ipc.js';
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
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    void window.skena?.hasAiApiKey(aiProvider).then(setHasStoredKey);
  }, [aiProvider]);

  useEffect(() => {
    void window.skena?.getBrowserStatus().then(setBrowserStatus);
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

  const handleSave = async () => {
    if (apiKeyInput.trim()) {
      const res = await window.skena?.setAiApiKey({
        provider: aiProvider,
        apiKey: apiKeyInput.trim(),
      });
      if (res && !res.ok) {
        setStatusMsg(`Gagal menyimpan API Key: ${res.error}`);
        return;
      }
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
    });
    setShowSettingsModal(false);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ width: 600 }}>
        <h2>Pengaturan Aplikasi</h2>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div className="field">
            <label>Tema</label>
            <select value={theme} onChange={(e) => setTheme(e.target.value as 'dark' | 'light')}>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </div>

          <div className="field">
            <label>Bahasa</label>
            <select value={language} onChange={(e) => setLanguage(e.target.value as 'id' | 'en')}>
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
              <span className={`badge ${browserStatus?.chromiumInstalled ? 'passed' : 'failed'}`}>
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
            <div style={{ fontSize: 11, color: 'var(--accent)', marginTop: 4 }}>{updateMsg}</div>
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
              <strong style={{ color: 'var(--text-primary)' }}>Panduan Ukuran Model Ollama:</strong>
              <div>
                • <strong>3B (Minimal, RAM 8 GB):</strong> <code>ollama pull qwen2.5-coder:3b</code>
              </div>
              <div>
                • <strong>7B–8B (Disarankan, RAM 16 GB):</strong>{' '}
                <code>ollama pull qwen2.5-coder:7b</code>
              </div>
              <div>
                • <strong>14B+ (Optimal, RAM 24 GB+):</strong>{' '}
                <code>ollama pull qwen2.5-coder:14b</code>
              </div>
              <div>• Hindari model &lt; 3B karena sering menghasilkan JSON tidak valid.</div>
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

          {statusMsg && (
            <div style={{ fontSize: 12, color: 'var(--accent)', marginBottom: 8 }}>{statusMsg}</div>
          )}
        </div>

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

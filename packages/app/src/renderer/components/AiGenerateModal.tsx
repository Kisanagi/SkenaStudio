import type { TestCase, TestStep } from '@skena/schema';
import { AlertTriangle, Save, Settings, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { slugify } from '../../shared/slug.js';
import { useIdeStore } from '../store/useIdeStore.js';

const HIGH_RISK_KEYWORDS = new Set([
  'launchDesktopApp',
  'launchWindowsApp',
  'attachDesktopApp',
  'attachWindowsApp',
  'executeJS',
  'dbConnect',
  'dbQuery',
  'uploadFile',
  'sendRequest',
]);

function collectHighRiskSteps(steps: readonly TestStep[], acc: string[] = []): string[] {
  for (const s of steps) {
    if (HIGH_RISK_KEYWORDS.has(s.keyword)) {
      acc.push(`${s.id}: ${s.keyword}`);
    }
    if (s.steps) collectHighRiskSteps(s.steps, acc);
    if (s.elseSteps) collectHighRiskSteps(s.elseSteps, acc);
    if (s.catchSteps) collectHighRiskSteps(s.catchSteps, acc);
    if (s.finallySteps) collectHighRiskSteps(s.finallySteps, acc);
  }
  return acc;
}

export function AiGenerateModal() {
  const { project, settings, setShowAiModal, setShowSettingsModal, refreshProject, openFile } =
    useIdeStore();

  const [caseName, setCaseName] = useState('AI Generated Test');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState<TestCase | null>(null);
  const [error, setError] = useState<string | null>(null);

  const riskySteps = useMemo(
    () => (generated ? collectHighRiskSteps(generated.steps) : []),
    [generated],
  );

  const handleGenerate = async () => {
    if (!project || !prompt.trim()) return;
    setLoading(true);
    setError(null);
    setGenerated(null);
    try {
      const res = await window.skena?.generateTestCase({
        projectDir: project.rootDir,
        caseName: caseName.trim() || 'AI Generated Test',
        prompt: prompt.trim(),
      });
      if (!res) return;
      if (!res.ok) setError(res.error);
      else setGenerated(res.testCase);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!project || !generated) return;
    const slug = slugify(generated.name, 'ai-test');
    const relPath = `Test Cases/${slug}.tc.json`;
    const res = await window.skena?.writeFile({
      projectDir: project.rootDir,
      relPath,
      content: `${JSON.stringify(generated, null, 2)}\n`,
    });
    if (res?.ok) {
      await refreshProject();
      await openFile(relPath);
      setShowAiModal(false);
    } else if (res) {
      setError(res.error);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ width: 680 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={16} /> Generate Test Case dengan AI
          </h2>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn"
              onClick={() => {
                setShowAiModal(false);
                setShowSettingsModal(true);
              }}
            >
              <Settings size={13} /> {settings.aiProvider} ({settings.aiModel})
            </button>
            <button className="btn" onClick={() => setShowAiModal(false)}>
              Tutup
            </button>
          </div>
        </div>

        <div className="field">
          <label>Nama Test Case</label>
          <input value={caseName} onChange={(e) => setCaseName(e.target.value)} />
        </div>

        <div className="field">
          <label>Deskripsi Skenario (Bahasa Indonesia / Inggris)</label>
          <textarea
            rows={4}
            placeholder="Contoh: Buka halaman ${baseUrl}, isi username dengan demo dan password dengan secret, klik tombol Sign in, lalu verifikasi tulisan Welcome, demo!"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
        </div>

        {error && (
          <div style={{ color: 'var(--danger)', marginBottom: 10, fontSize: 12 }}>{error}</div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <button
            className="btn btn-primary"
            disabled={loading || !prompt.trim()}
            onClick={() => void handleGenerate()}
          >
            <Sparkles size={14} /> {loading ? 'Menghasilkan langkah…' : 'Generate Test Case'}
          </button>
          {generated && (
            <button className="btn btn-primary" onClick={() => void handleSave()}>
              <Save size={14} /> Simpan ke Proyek ({generated.steps.length} step)
            </button>
          )}
        </div>

        {generated && riskySteps.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              padding: 10,
              marginBottom: 10,
              borderRadius: 6,
              border: '1px solid var(--warning)',
              background: 'rgba(245, 158, 11, 0.12)',
              fontSize: 12,
            }}
          >
            <AlertTriangle
              size={15}
              color="var(--warning)"
              style={{ flexShrink: 0, marginTop: 1 }}
            />
            <div>
              <strong>Perhatian Keamanan (Review Step AI):</strong> Output AI memuat keyword
              sensitif ({riskySteps.join(', ')}). Periksa argumen URL, query, atau path aplikasi
              sebelum menjalankan Test Case ini.
            </div>
          </div>
        )}

        {generated && (
          <div style={{ maxHeight: 260, overflowY: 'auto' }}>
            <table className="grid">
              <thead>
                <tr>
                  <th style={{ width: 70 }}>Step</th>
                  <th style={{ width: 140 }}>Keyword</th>
                  <th>Args</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {generated.steps.map((s) => (
                  <tr key={s.id}>
                    <td>{s.id}</td>
                    <td>
                      <code>{s.keyword}</code>
                    </td>
                    <td>
                      <code style={{ fontSize: 11 }}>{JSON.stringify(s.args)}</code>
                    </td>
                    <td>{s.description ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

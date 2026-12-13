import { TestSuiteSchema, type BrowserType, type TestSuite } from '@skena/schema';
import { Play, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { useIdeStore } from '../../store/useIdeStore.js';

interface Props {
  relPath: string;
  content: string;
  onChange: (next: string) => void;
}

export function TestSuiteEditor({ relPath, content, onChange }: Props) {
  const { project, isRunning, startRun } = useIdeStore();

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: TestSuiteSchema.parse(JSON.parse(content)) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  }, [content]);

  if (!parsed.ok) {
    return <div style={{ color: 'var(--danger)' }}>Invalid Test Suite JSON: {parsed.error}</div>;
  }

  const update = (updater: (suite: TestSuite) => TestSuite) => {
    onChange(`${JSON.stringify(updater(parsed.data), null, 2)}\n`);
  };

  const toggleCase = (casePath: string) => {
    const exists = parsed.data.testCases.includes(casePath);
    if (exists && parsed.data.testCases.length <= 1) return;
    update((s) => ({
      ...s,
      testCases: exists ? s.testCases.filter((c) => c !== casePath) : [...s.testCases, casePath],
    }));
  };

  const availableCases = project?.testCases ?? [];
  const missingCases = parsed.data.testCases.filter((tc) => !availableCases.includes(tc));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0 }}>{parsed.data.name}</h3>
        <button
          className="btn btn-primary"
          disabled={isRunning}
          onClick={() => void startRun(relPath)}
        >
          <Play size={14} /> Run This Suite
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12 }}>
        <div className="field">
          <label>Suite Name</label>
          <input
            value={parsed.data.name}
            onChange={(e) => update((s) => ({ ...s, name: e.target.value }))}
          />
        </div>
        <div className="field">
          <label>Default Browser</label>
          <select
            value={parsed.data.browser ?? 'chromium'}
            onChange={(e) => update((s) => ({ ...s, browser: e.target.value as BrowserType }))}
          >
            <option value="chromium">chromium</option>
            <option value="firefox">firefox</option>
            <option value="webkit">webkit</option>
          </select>
        </div>
        <div className="field">
          <label>Retry Count</label>
          <input
            type="number"
            min={0}
            value={parsed.data.retryCount}
            onChange={(e) => update((s) => ({ ...s, retryCount: Number(e.target.value) }))}
          />
        </div>
        <div className="field">
          <label>Stop on Failure</label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
            <input
              type="checkbox"
              checked={parsed.data.stopOnFailure}
              onChange={(e) => update((s) => ({ ...s, stopOnFailure: e.target.checked }))}
            />
            Stop immediately
          </label>
        </div>
      </div>

      <div>
        <strong>Included Test Cases</strong>
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {availableCases.map((tcPath) => (
            <label key={tcPath} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={parsed.data.testCases.includes(tcPath)}
                onChange={() => toggleCase(tcPath)}
              />
              <span>{tcPath}</span>
            </label>
          ))}
          {missingCases.map((tcPath) => (
            <div
              key={tcPath}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                color: 'var(--warning)',
              }}
            >
              <span>{tcPath} (file tidak ditemukan)</span>
              <button
                className="btn-icon"
                title="Hapus referensi dari suite"
                disabled={parsed.data.testCases.length <= 1}
                onClick={() => toggleCase(tcPath)}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
          {availableCases.length === 0 && (
            <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
              Belum ada Test Case di proyek. Buat dengan tombol + Case di Explorer.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

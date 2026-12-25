import type { BrowserType, TestSuiteCollection, TestSuiteCollectionEntry } from '@skena/schema';
import { Layers, Play, Plus, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { DraftCollectionSchema } from '../../lib/editor-drafts.js';
import { useIdeStore } from '../../store/useIdeStore.js';

interface Props {
  relPath: string;
  content: string;
  onChange: (next: string) => void;
}

export function TestSuiteCollectionEditor({ relPath, content, onChange }: Props) {
  const { project, isRunning, startRun } = useIdeStore();

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: DraftCollectionSchema.parse(JSON.parse(content)) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  }, [content]);

  if (!parsed.ok) {
    return (
      <div style={{ color: 'var(--danger)' }}>
        Invalid Test Suite Collection JSON: {parsed.error}
      </div>
    );
  }

  const update = (updater: (col: TestSuiteCollection) => TestSuiteCollection) => {
    onChange(`${JSON.stringify(updater(parsed.data), null, 2)}\n`);
  };

  const suites = project?.testSuites ?? [];
  const profiles = project?.profiles ?? ['default'];

  const addEntry = () => {
    const next: TestSuiteCollectionEntry = {
      suiteRef: suites[0] ?? 'Test Suites/smoke.suite.json',
      browser: 'chromium',
      profile: profiles[0] ?? 'default',
      enabled: true,
    };
    update((c) => ({ ...c, entries: [...c.entries, next] }));
  };

  const updateEntry = (idx: number, patch: Partial<TestSuiteCollectionEntry>) => {
    update((c) => ({
      ...c,
      entries: c.entries.map((entry, i) => (i === idx ? { ...entry, ...patch } : entry)),
    }));
  };

  const removeEntry = (idx: number) => {
    if (parsed.data.entries.length <= 1) return;
    update((c) => ({
      ...c,
      entries: c.entries.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Layers size={16} /> {parsed.data.name}
        </h3>
        <button
          className="btn btn-primary"
          disabled={isRunning}
          onClick={() => void startRun(relPath)}
        >
          <Play size={14} /> Run Collection
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px 150px', gap: 12 }}>
        <div className="field">
          <label>Collection Name</label>
          <input
            value={parsed.data.name}
            onChange={(e) => update((c) => ({ ...c, name: e.target.value }))}
          />
        </div>
        <div className="field">
          <label>Execution Mode</label>
          <select
            value={parsed.data.executionMode}
            onChange={(e) =>
              update((c) => ({
                ...c,
                executionMode: e.target.value as 'sequential' | 'parallel',
              }))
            }
          >
            <option value="sequential">Sequential</option>
            <option value="parallel">Parallel</option>
          </select>
        </div>
        <div className="field">
          <label>Max Concurrency</label>
          <input
            type="number"
            min={1}
            max={16}
            value={parsed.data.maxConcurrency}
            disabled={parsed.data.executionMode !== 'parallel'}
            onChange={(e) =>
              update((c) => ({
                ...c,
                maxConcurrency: Math.max(1, Number(e.target.value) || 1),
              }))
            }
          />
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>Suite Execution Matrix ({parsed.data.entries.length})</strong>
        <button className="btn" onClick={addEntry}>
          <Plus size={12} /> Tambah Suite
        </button>
      </div>

      <table className="grid">
        <thead>
          <tr>
            <th style={{ width: 42 }}>On</th>
            <th>Test Suite</th>
            <th style={{ width: 140 }}>Browser</th>
            <th style={{ width: 160 }}>Profile</th>
            <th style={{ width: 52 }}></th>
          </tr>
        </thead>
        <tbody>
          {parsed.data.entries.map((entry, idx) => (
            <tr key={idx}>
              <td style={{ textAlign: 'center' }}>
                <input
                  type="checkbox"
                  checked={entry.enabled}
                  onChange={(e) => updateEntry(idx, { enabled: e.target.checked })}
                />
              </td>
              <td>
                <select
                  style={{ width: '100%' }}
                  value={entry.suiteRef}
                  onChange={(e) => updateEntry(idx, { suiteRef: e.target.value })}
                >
                  {!suites.includes(entry.suiteRef) && (
                    <option value={entry.suiteRef}>{entry.suiteRef}</option>
                  )}
                  {suites.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <select
                  style={{ width: '100%' }}
                  value={entry.browser}
                  onChange={(e) => updateEntry(idx, { browser: e.target.value as BrowserType })}
                >
                  <option value="chromium">chromium</option>
                  <option value="firefox">firefox</option>
                  <option value="webkit">webkit</option>
                </select>
              </td>
              <td>
                <select
                  style={{ width: '100%' }}
                  value={entry.profile}
                  onChange={(e) => updateEntry(idx, { profile: e.target.value })}
                >
                  {!profiles.includes(entry.profile) && (
                    <option value={entry.profile}>{entry.profile}</option>
                  )}
                  {profiles.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </td>
              <td style={{ textAlign: 'center' }}>
                <button
                  className="btn-icon"
                  title="Hapus baris"
                  disabled={parsed.data.entries.length <= 1}
                  onClick={() => removeEntry(idx)}
                >
                  <Trash2 size={13} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

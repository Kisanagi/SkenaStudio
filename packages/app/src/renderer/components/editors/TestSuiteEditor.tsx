import type { BrowserType, DataBinding, TestSuite } from '@skena/schema';
import { Database, Play, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DraftTestSuiteSchema } from '../../lib/editor-drafts.js';
import { useIdeStore } from '../../store/useIdeStore.js';

interface Props {
  relPath: string;
  content: string;
  onChange: (next: string) => void;
}

export function TestSuiteEditor({ relPath, content, onChange }: Props) {
  const { project, isRunning, startRun } = useIdeStore();
  const [columnsByFile, setColumnsByFile] = useState<Record<string, string[]>>({});
  const [newVarByIdx, setNewVarByIdx] = useState<Record<number, string>>({});
  const [newColByIdx, setNewColByIdx] = useState<Record<number, string>>({});

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: DraftTestSuiteSchema.parse(JSON.parse(content)) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  }, [content]);

  const dataFiles = project?.dataFiles ?? [];
  const bindingFilesKey = parsed.ok
    ? parsed.data.dataBindings.map((b) => `${b.dataFile}::${b.sheetName ?? ''}`).join('|')
    : '';

  useEffect(() => {
    if (!project || !parsed.ok || !window.skena) return;
    const filesToLoad = new Set<string>(parsed.data.dataBindings.map((b) => b.dataFile));
    for (const file of filesToLoad) {
      if (!file || columnsByFile[file]) continue;
      void window.skena.readTestData({ projectDir: project.rootDir, relPath: file }).then((res) => {
        if (res.ok) {
          setColumnsByFile((prev) => ({ ...prev, [file]: res.columns }));
        }
      });
    }
  }, [project?.rootDir, bindingFilesKey]);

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

  const addDataBinding = () => {
    const defaultCase = parsed.data.testCases[0] ?? project?.testCases[0] ?? '';
    const defaultFile = dataFiles[0] ?? 'Test Data/users.csv';
    if (!defaultCase) return;
    const nextBinding: DataBinding = {
      testCase: defaultCase,
      dataFile: defaultFile,
      mapping: {},
    };
    update((s) => ({
      ...s,
      dataBindings: [...s.dataBindings, nextBinding],
    }));
  };

  const updateBinding = (idx: number, patch: Partial<DataBinding>) => {
    update((s) => ({
      ...s,
      dataBindings: s.dataBindings.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
    }));
  };

  const removeBinding = (idx: number) => {
    update((s) => ({
      ...s,
      dataBindings: s.dataBindings.filter((_, i) => i !== idx),
    }));
  };

  const addMappingPair = (idx: number) => {
    const varName = (newVarByIdx[idx] ?? '').trim();
    const colName = (newColByIdx[idx] ?? '').trim();
    if (!varName || !colName) return;
    const current = parsed.data.dataBindings[idx];
    if (!current) return;
    updateBinding(idx, {
      mapping: { ...current.mapping, [varName]: colName },
    });
    setNewVarByIdx((prev) => ({ ...prev, [idx]: '' }));
    setNewColByIdx((prev) => ({ ...prev, [idx]: '' }));
  };

  const removeMappingPair = (idx: number, varName: string) => {
    const current = parsed.data.dataBindings[idx];
    if (!current) return;
    const nextMapping = { ...current.mapping };
    delete nextMapping[varName];
    updateBinding(idx, { mapping: nextMapping });
  };

  const availableCases = project?.testCases ?? [];
  const missingCases = parsed.data.testCases.filter((tc) => !availableCases.includes(tc));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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

      <div
        style={{
          borderTop: '1px solid var(--border)',
          paddingTop: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Database size={14} /> Data-Driven Binding (CSV / Excel)
          </strong>
          <button
            className="btn"
            onClick={addDataBinding}
            disabled={parsed.data.testCases.length === 0}
          >
            <Plus size={12} /> Tambah Data Binding
          </button>
        </div>

        {parsed.data.dataBindings.length === 0 && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Belum ada data binding. Tambahkan file CSV/Excel di folder <code>Test Data/</code> lalu
            bind ke Test Case untuk menjalankan 1 iterasi per baris data.
          </div>
        )}

        {parsed.data.dataBindings.map((binding, idx) => {
          const detectedCols = columnsByFile[binding.dataFile] ?? [];
          return (
            <div
              key={idx}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                background: 'var(--bg-elevated)',
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 140px auto', gap: 8 }}>
                <div className="field">
                  <label>Test Case</label>
                  <select
                    value={binding.testCase}
                    onChange={(e) => updateBinding(idx, { testCase: e.target.value })}
                  >
                    {parsed.data.testCases.map((tc) => (
                      <option key={tc} value={tc}>
                        {tc}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>File Test Data (CSV/Excel)</label>
                  {dataFiles.length > 0 ? (
                    <select
                      value={binding.dataFile}
                      onChange={(e) => updateBinding(idx, { dataFile: e.target.value })}
                    >
                      {!dataFiles.includes(binding.dataFile) && (
                        <option value={binding.dataFile}>{binding.dataFile}</option>
                      )}
                      {dataFiles.map((df) => (
                        <option key={df} value={df}>
                          {df}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={binding.dataFile}
                      onChange={(e) => updateBinding(idx, { dataFile: e.target.value })}
                      placeholder="Test Data/users.csv"
                    />
                  )}
                </div>
                <div className="field">
                  <label>Sheet (Excel)</label>
                  <input
                    value={binding.sheetName ?? ''}
                    placeholder="opsional"
                    onChange={(e) =>
                      updateBinding(idx, { sheetName: e.target.value.trim() || undefined })
                    }
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button
                    className="btn-icon"
                    title="Hapus binding"
                    onClick={() => removeBinding(idx)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {detectedCols.length > 0 && (
                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                  Kolom terdeteksi: {detectedCols.map((c) => `\${${c}}`).join(', ')} (otomatis
                  tersedia; tambahkan mapping di bawah untuk alias variabel)
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {Object.entries(binding.mapping).map(([varName, colName]) => (
                  <div
                    key={varName}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}
                  >
                    <code>{`\${${varName}}`}</code>
                    <span>←</span>
                    <code>{colName}</code>
                    <button
                      className="btn-icon"
                      title="Hapus mapping"
                      onClick={() => removeMappingPair(idx, varName)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <input
                    placeholder="Nama variabel (cth: user)"
                    value={newVarByIdx[idx] ?? ''}
                    onChange={(e) => setNewVarByIdx((p) => ({ ...p, [idx]: e.target.value }))}
                    style={{ width: 170 }}
                  />
                  <span>←</span>
                  {detectedCols.length > 0 ? (
                    <select
                      value={newColByIdx[idx] ?? ''}
                      onChange={(e) => setNewColByIdx((p) => ({ ...p, [idx]: e.target.value }))}
                      style={{ width: 170 }}
                    >
                      <option value="">-- Pilih kolom --</option>
                      {detectedCols.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      placeholder="Nama kolom"
                      value={newColByIdx[idx] ?? ''}
                      onChange={(e) => setNewColByIdx((p) => ({ ...p, [idx]: e.target.value }))}
                      style={{ width: 170 }}
                    />
                  )}
                  <button className="btn" onClick={() => addMappingPair(idx)}>
                    <Plus size={12} /> Map
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

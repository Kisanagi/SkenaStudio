import Editor, { type OnMount } from '@monaco-editor/react';
import { validateTestCaseStatic } from '@skena/core/validator';
import { TestCaseSchema, type TestCase, type TestStep } from '@skena/schema';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bug,
  CheckCircle2,
  Code2,
  Pause,
  Play,
  Plus,
  SkipForward,
  Square,
  StepForward,
  Table2,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useIdeStore } from '../../store/useIdeStore.js';

interface Props {
  relPath: string;
  content: string;
  onChange: (next: string) => void;
}

export function TestCaseEditor({ relPath, content, onChange }: Props) {
  const {
    keywords,
    project,
    selectedProfile,
    settings,
    isRunning,
    isDebugMode,
    debugPaused,
    breakpointsByCase,
    toggleBreakpoint,
    startCaseRun,
    debugPause,
    debugResume,
    debugStepOver,
    stopRun,
    setBottomTab,
  } = useIdeStore();
  const [viewMode, setViewMode] = useState<'manual' | 'script'>('manual');
  const [selectedStepIds, setSelectedStepIds] = useState<string[]>([]);
  const completionDisposableRef = useRef<{ dispose: () => void } | null>(null);

  useEffect(() => {
    setSelectedStepIds([]);
  }, [relPath]);

  useEffect(() => {
    return () => {
      completionDisposableRef.current?.dispose();
      completionDisposableRef.current = null;
    };
  }, []);

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: TestCaseSchema.parse(JSON.parse(content)) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  }, [content]);

  const staticIssues = useMemo(() => {
    if (!parsed.ok) return [];
    return validateTestCaseStatic(parsed.data, {
      file: relPath,
      knownKeywords: keywords.map((k) => k.name),
      objectIds: project?.objectIds,
      apiRequestIds: project?.apiRequestIds,
      checkpointIds: project?.checkpointIds,
      profileVariableNames: project?.profileVariables[selectedProfile],
    });
  }, [parsed, relPath, keywords, project, selectedProfile]);

  const errorCount = staticIssues.filter((i) => i.severity === 'error').length;
  const warningCount = staticIssues.filter((i) => i.severity === 'warning').length;
  const breakpoints = breakpointsByCase[relPath] ?? [];
  const isPausedHere = Boolean(parsed.ok && debugPaused && debugPaused.caseId === parsed.data.id);

  const toggleSelectStep = (stepId: string) => {
    setSelectedStepIds((prev) =>
      prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId],
    );
  };

  const updateCase = (updater: (tc: TestCase) => TestCase) => {
    if (!parsed.ok) return;
    const next = updater(parsed.data);
    onChange(`${JSON.stringify(next, null, 2)}\n`);
  };

  const handleEditorMount: OnMount = (_editor, monaco) => {
    completionDisposableRef.current?.dispose();
    completionDisposableRef.current = monaco.languages.registerCompletionItemProvider('json', {
      provideCompletionItems: (
        model: Parameters<
          Parameters<
            typeof monaco.languages.registerCompletionItemProvider
          >[1]['provideCompletionItems']
        >[0],
        position: Parameters<
          Parameters<
            typeof monaco.languages.registerCompletionItemProvider
          >[1]['provideCompletionItems']
        >[1],
      ) => {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };
        return {
          suggestions: keywords.map((kw) => ({
            label: kw.name,
            kind: monaco.languages.CompletionItemKind.Function,
            documentation: `${kw.description} (${kw.argNames.join(', ')})`,
            insertText: kw.name,
            range,
          })),
        };
      },
    });
  };

  const addStep = () => {
    updateCase((tc) => ({
      ...tc,
      steps: [
        ...tc.steps,
        {
          id: `step-${tc.steps.length + 1}`,
          keyword: keywords[0]?.name ?? 'click',
          args: {},
          description: '',
          enabled: true,
          continueOnFailure: false,
        },
      ],
    }));
  };

  const updateStep = (index: number, patch: Partial<TestStep>) => {
    updateCase((tc) => ({
      ...tc,
      steps: tc.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    }));
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    updateCase((tc) => {
      const target = index + delta;
      if (target < 0 || target >= tc.steps.length) return tc;
      const steps = [...tc.steps];
      const item = steps[index]!;
      steps[index] = steps[target]!;
      steps[target] = item;
      return { ...tc, steps };
    });
  };

  const removeStep = (index: number) => {
    updateCase((tc) => ({
      ...tc,
      steps: tc.steps.filter((_, i) => i !== index),
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            className={`btn ${viewMode === 'manual' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('manual')}
          >
            <Table2 size={14} /> Manual Mode
          </button>
          <button
            className={`btn ${viewMode === 'script' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('script')}
          >
            <Code2 size={14} /> Script Mode (Monaco)
          </button>

          {parsed.ok && (
            <>
              <button
                className="btn btn-primary"
                disabled={isRunning}
                title="Jalankan hanya Test Case ini (Ctrl+F5)"
                onClick={() => void startCaseRun(relPath)}
              >
                <Play size={14} /> Run Case
              </button>
              <button
                className="btn"
                disabled={isRunning}
                title="Debug step-by-step dengan breakpoint (Ctrl+Shift+F5)"
                onClick={() => void startCaseRun(relPath, { debug: true })}
              >
                <Bug size={14} /> Debug
              </button>
              {selectedStepIds.length > 0 && (
                <button
                  className="btn"
                  disabled={isRunning}
                  title="Jalankan hanya step yang dipilih"
                  onClick={() => void startCaseRun(relPath, { stepIds: selectedStepIds })}
                >
                  <Play size={13} /> Run Selected ({selectedStepIds.length})
                </button>
              )}
              <button
                className="btn"
                style={{
                  borderColor:
                    errorCount > 0
                      ? 'var(--danger)'
                      : warningCount > 0
                        ? 'var(--warning)'
                        : 'var(--success)',
                  color:
                    errorCount > 0
                      ? 'var(--danger)'
                      : warningCount > 0
                        ? 'var(--warning)'
                        : 'var(--success)',
                }}
                title="Lihat detail validasi statis di panel Masalah"
                onClick={() => setBottomTab('problems')}
              >
                {errorCount > 0 || warningCount > 0 ? (
                  <>
                    <AlertTriangle size={13} /> {errorCount} error · {warningCount} warn
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={13} /> Valid
                  </>
                )}
              </button>
            </>
          )}
        </div>

        {viewMode === 'manual' && parsed.ok && (
          <button className="btn btn-primary" onClick={addStep}>
            <Plus size={14} /> Add Step
          </button>
        )}
      </div>

      {isRunning && isDebugMode && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 6,
            border: `1px solid ${debugPaused ? 'var(--warning)' : 'var(--accent)'}`,
            background: debugPaused ? 'rgba(245, 158, 11, 0.12)' : 'rgba(59, 130, 246, 0.1)',
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 600 }}>
            {debugPaused
              ? `⏸ Paused at ${debugPaused.stepId} (${debugPaused.keyword}) — ${debugPaused.reason}`
              : '🐞 Debug session berjalan…'}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {!debugPaused ? (
              <button className="btn" onClick={() => void debugPause()}>
                <Pause size={13} /> Jeda (F6)
              </button>
            ) : (
              <>
                <button className="btn btn-primary" onClick={() => void debugResume()}>
                  <Play size={13} /> Lanjut (F8)
                </button>
                <button className="btn" onClick={() => void debugStepOver()}>
                  <StepForward size={13} /> Step Over (F10)
                </button>
              </>
            )}
            <button className="btn btn-danger" onClick={() => void stopRun()}>
              <Square size={12} /> Stop
            </button>
          </div>
        </div>
      )}

      {viewMode === 'script' || !parsed.ok ? (
        <div style={{ flex: 1, minHeight: 320, border: '1px solid var(--border)' }}>
          {!parsed.ok && (
            <div style={{ padding: 8, color: 'var(--danger)', fontSize: 12 }}>
              JSON tidak valid ({parsed.error}) — perbaiki di Script Mode.
            </div>
          )}
          <Editor
            height="100%"
            defaultLanguage="json"
            theme={settings.theme === 'dark' ? 'vs-dark' : 'light'}
            value={content}
            onChange={(val) => onChange(val ?? '')}
            onMount={handleEditorMount}
            options={{ minimap: { enabled: false }, fontSize: 13, tabSize: 2 }}
          />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label>Test Case Name</label>
              <input
                value={parsed.data.name}
                onChange={(e) => updateCase((tc) => ({ ...tc, name: e.target.value }))}
              />
            </div>
            <div className="field" style={{ flex: 2 }}>
              <label>Description</label>
              <input
                value={parsed.data.description ?? ''}
                onChange={(e) => updateCase((tc) => ({ ...tc, description: e.target.value }))}
              />
            </div>
          </div>

          <table className="grid">
            <thead>
              <tr>
                <th style={{ width: 28 }} title="Breakpoint (klik untuk toggle)">
                  BP
                </th>
                <th style={{ width: 28 }} title="Pilih step untuk Run Selected">
                  Sel
                </th>
                <th style={{ width: 32 }}>On</th>
                <th style={{ width: 92 }}>ID</th>
                <th style={{ width: 170 }}>Keyword</th>
                <th>Arguments</th>
                <th style={{ width: 170 }}>Description</th>
                <th style={{ width: 120 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {parsed.data.steps.map((step, idx) => {
                const kwMeta = keywords.find((k) => k.name === step.keyword);
                const argKeys = Array.from(
                  new Set([...(kwMeta?.argNames ?? []), ...Object.keys(step.args)]),
                );
                const hasBp = breakpoints.includes(step.id);
                const isSelected = selectedStepIds.includes(step.id);
                const isRowPaused = Boolean(isPausedHere && debugPaused?.stepId === step.id);
                const stepIssues = staticIssues.filter((i) => i.stepId === step.id);
                const stepHasError = stepIssues.some((i) => i.severity === 'error');

                return (
                  <tr
                    key={`${step.id}-${idx}`}
                    style={{
                      background: isRowPaused
                        ? 'rgba(245, 158, 11, 0.18)'
                        : stepHasError
                          ? 'rgba(239, 68, 68, 0.08)'
                          : undefined,
                    }}
                  >
                    <td style={{ textAlign: 'center' }}>
                      <button
                        className="btn-icon"
                        title={
                          hasBp
                            ? `Hapus breakpoint di ${step.id}`
                            : `Pasang breakpoint di ${step.id}`
                        }
                        onClick={() => toggleBreakpoint(relPath, step.id)}
                        style={{ padding: 2 }}
                      >
                        <span
                          style={{
                            display: 'inline-block',
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            background: hasBp ? 'var(--danger)' : 'transparent',
                            border: `1.5px solid ${hasBp ? 'var(--danger)' : 'var(--border)'}`,
                          }}
                        />
                      </button>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        title="Pilih untuk Run Selected Steps"
                        checked={isSelected}
                        onChange={() => toggleSelectStep(step.id)}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={step.enabled}
                        onChange={(e) => updateStep(idx, { enabled: e.target.checked })}
                      />
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        {isRowPaused && (
                          <span style={{ color: 'var(--warning)', fontWeight: 700 }}>▶</span>
                        )}
                        <input
                          style={{ width: '100%' }}
                          value={step.id}
                          onChange={(e) => updateStep(idx, { id: e.target.value })}
                        />
                      </div>
                    </td>
                    <td>
                      <select
                        style={{ width: '100%' }}
                        value={step.keyword}
                        onChange={(e) => updateStep(idx, { keyword: e.target.value })}
                      >
                        {keywords.map((kw) => (
                          <option key={kw.name} value={kw.name}>
                            {kw.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {argKeys.length === 0 && (
                          <span style={{ color: 'var(--text-secondary)' }}>—</span>
                        )}
                        {argKeys.map((argKey) => {
                          const rawVal = step.args[argKey];
                          const strVal = rawVal === undefined ? '' : String(rawVal);

                          if (argKey === 'objectId' && project && project.objectIds.length > 0) {
                            return (
                              <label
                                key={argKey}
                                style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                              >
                                <span style={{ color: 'var(--text-secondary)' }}>{argKey}:</span>
                                <select
                                  value={strVal}
                                  onChange={(e) => {
                                    const nextArgs = { ...step.args };
                                    if (e.target.value) nextArgs[argKey] = e.target.value;
                                    else delete nextArgs[argKey];
                                    updateStep(idx, { args: nextArgs });
                                  }}
                                >
                                  <option value="">(none)</option>
                                  {project.objectIds.map((oid) => (
                                    <option key={oid} value={oid}>
                                      {oid}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            );
                          }

                          return (
                            <label
                              key={argKey}
                              style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                            >
                              <span style={{ color: 'var(--text-secondary)' }}>{argKey}:</span>
                              <input
                                style={{ width: 140 }}
                                value={strVal}
                                onChange={(e) => {
                                  const nextArgs = { ...step.args };
                                  if (e.target.value === '') delete nextArgs[argKey];
                                  else nextArgs[argKey] = e.target.value;
                                  updateStep(idx, { args: nextArgs });
                                }}
                              />
                            </label>
                          );
                        })}
                      </div>
                      {stepIssues.length > 0 && (
                        <div
                          style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 2 }}
                        >
                          {stepIssues.map((issue, issueIdx) => (
                            <span
                              key={issueIdx}
                              style={{
                                fontSize: 11,
                                color:
                                  issue.severity === 'error' ? 'var(--danger)' : 'var(--warning)',
                              }}
                            >
                              {issue.severity === 'error' ? '✖' : '⚠'} {issue.message}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      <input
                        style={{ width: '100%' }}
                        value={step.description ?? ''}
                        onChange={(e) => updateStep(idx, { description: e.target.value })}
                      />
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 2 }}>
                        <button
                          className="btn-icon"
                          title={`Run from ${step.id}`}
                          disabled={isRunning}
                          onClick={() => void startCaseRun(relPath, { fromStepId: step.id })}
                        >
                          <SkipForward size={13} />
                        </button>
                        <button className="btn-icon" title="Naik" onClick={() => moveStep(idx, -1)}>
                          <ArrowUp size={13} />
                        </button>
                        <button className="btn-icon" title="Turun" onClick={() => moveStep(idx, 1)}>
                          <ArrowDown size={13} />
                        </button>
                        <button
                          className="btn-icon"
                          title="Hapus step"
                          onClick={() => removeStep(idx)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

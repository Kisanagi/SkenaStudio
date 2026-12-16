import Editor, { type OnMount } from '@monaco-editor/react';
import { stepsToTypeScript, typeScriptToSteps } from '@skena/core/script-codec';
import { validateTestCaseStatic } from '@skena/core/validator';
import {
  TestCaseSchema,
  TestObjectSchema,
  type TestCase,
  type TestObject,
  type TestStep,
} from '@skena/schema';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Bug,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileJson,
  GripVertical,
  Pause,
  Play,
  Plus,
  RefreshCw,
  SkipForward,
  Square,
  StepForward,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { KeywordMeta, TreeNode } from '../../../shared/ipc.js';
import {
  suggestedPythonFilename,
  testCaseToPythonPlaywright,
  type PythonExportStyle,
} from '../../lib/python-playwright-exporter.js';
import { useIdeStore } from '../../store/useIdeStore.js';

function collectObjectFilePaths(nodes: readonly TreeNode[]): string[] {
  const result: string[] = [];
  for (const node of nodes) {
    if (node.kind === 'file' && node.name.endsWith('.obj.json')) {
      result.push(node.relPath);
    } else if (node.children) {
      result.push(...collectObjectFilePaths(node.children));
    }
  }
  return result;
}

interface Props {
  relPath: string;
  content: string;
  onChange: (next: string) => void;
}

type BranchKey = 'steps' | 'elseSteps' | 'catchSteps' | 'finallySteps';

function getStepBranches(keyword: string): Array<{ key: BranchKey; label: string }> {
  switch (keyword) {
    case 'if':
      return [
        { key: 'steps', label: 'Then (jika kondisi benar)' },
        { key: 'elseSteps', label: 'Else (jika kondisi salah)' },
      ];
    case 'for':
    case 'while':
      return [{ key: 'steps', label: 'Loop Body' }];
    case 'try':
      return [
        { key: 'steps', label: 'Try Block' },
        { key: 'catchSteps', label: 'Catch Block' },
        { key: 'finallySteps', label: 'Finally Block' },
      ];
    default:
      return [];
  }
}

function NestedBranchEditor({
  branchLabel,
  steps,
  allKeywords,
  objectIds,
  testCases,
  onChange,
}: {
  branchLabel: string;
  steps: TestStep[];
  allKeywords: KeywordMeta[];
  objectIds: string[];
  testCases: string[];
  onChange: (next: TestStep[]) => void;
}) {
  const addChild = () => {
    onChange([
      ...steps,
      {
        id: `sub-${steps.length + 1}`,
        keyword: 'click',
        args: {},
        description: '',
        enabled: true,
        continueOnFailure: false,
      },
    ]);
  };

  const updateChild = (idx: number, patch: Partial<TestStep>) => {
    onChange(steps.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const removeChild = (idx: number) => {
    onChange(steps.filter((_, i) => i !== idx));
  };

  return (
    <div
      style={{
        marginTop: 6,
        marginLeft: 18,
        padding: '6px 10px',
        borderLeft: '2px solid var(--accent)',
        background: 'rgba(59, 130, 246, 0.05)',
        borderRadius: '0 4px 4px 0',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 6,
        }}
      >
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>
          {branchLabel} ({steps.length})
        </span>
        <button className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={addChild}>
          <Plus size={11} /> Step
        </button>
      </div>
      {steps.map((child, cIdx) => {
        const kwMeta = allKeywords.find((k) => k.name === child.keyword);
        const argKeys = Array.from(
          new Set([...(kwMeta?.argNames ?? []), ...Object.keys(child.args)]),
        );
        return (
          <div
            key={`${child.id}-${cIdx}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              marginBottom: 4,
              flexWrap: 'wrap',
            }}
          >
            <input
              style={{ width: 76 }}
              value={child.id}
              onChange={(e) => updateChild(cIdx, { id: e.target.value })}
            />
            <select
              value={child.keyword}
              onChange={(e) => updateChild(cIdx, { keyword: e.target.value })}
            >
              {allKeywords.map((kw) => (
                <option key={kw.name} value={kw.name}>
                  {kw.name}
                </option>
              ))}
            </select>
            {argKeys.map((argKey) => {
              const strVal = child.args[argKey] === undefined ? '' : String(child.args[argKey]);
              if (argKey === 'objectId' && objectIds.length > 0) {
                return (
                  <label
                    key={argKey}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                  >
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{argKey}:</span>
                    <select
                      value={strVal}
                      onChange={(e) => {
                        const nextArgs = { ...child.args };
                        if (e.target.value) nextArgs[argKey] = e.target.value;
                        else delete nextArgs[argKey];
                        updateChild(cIdx, { args: nextArgs });
                      }}
                    >
                      <option value="">(none)</option>
                      {objectIds.map((oid) => (
                        <option key={oid} value={oid}>
                          {oid}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              }
              if (argKey === 'testCase' && testCases.length > 0) {
                return (
                  <label
                    key={argKey}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                  >
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{argKey}:</span>
                    <select
                      value={strVal}
                      onChange={(e) => {
                        const nextArgs = { ...child.args };
                        if (e.target.value) nextArgs[argKey] = e.target.value;
                        else delete nextArgs[argKey];
                        updateChild(cIdx, { args: nextArgs });
                      }}
                    >
                      <option value="">(pilih case)</option>
                      {testCases.map((tcPath) => (
                        <option key={tcPath} value={tcPath}>
                          {tcPath}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              }
              return (
                <label
                  key={argKey}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                >
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{argKey}:</span>
                  <input
                    style={{ width: 120 }}
                    value={strVal}
                    onChange={(e) => {
                      const nextArgs = { ...child.args };
                      if (e.target.value === '') delete nextArgs[argKey];
                      else nextArgs[argKey] = e.target.value;
                      updateChild(cIdx, { args: nextArgs });
                    }}
                  />
                </label>
              );
            })}
            <button className="btn-icon" title="Hapus sub-step" onClick={() => removeChild(cIdx)}>
              <Trash2 size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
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
  const [viewMode, setViewMode] = useState<'manual' | 'script' | 'json'>('manual');
  const [selectedStepIds, setSelectedStepIds] = useState<string[]>([]);
  const [dragStepIdx, setDragStepIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [syncMessage, setSyncMessage] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(
    null,
  );
  const [showPythonExport, setShowPythonExport] = useState(false);
  const [pythonExportStyle, setPythonExportStyle] = useState<PythonExportStyle>('pytest');
  const [exportedObjects, setExportedObjects] = useState<Record<string, TestObject>>({});
  const [copiedPython, setCopiedPython] = useState(false);
  const completionDisposableRef = useRef<{ dispose: () => void } | null>(null);

  const allKeywords = useMemo(() => {
    const custom = project?.customKeywords ?? [];
    const seen = new Set(keywords.map((k) => k.name));
    return [...keywords, ...custom.filter((c) => !seen.has(c.name))];
  }, [keywords, project?.customKeywords]);

  const parsed = useMemo(() => {
    try {
      return { ok: true as const, data: TestCaseSchema.parse(JSON.parse(content)) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  }, [content]);

  useEffect(() => {
    setSelectedStepIds([]);
    setSyncMessage(null);
    if (parsed.ok && parsed.data.mode === 'script') {
      setViewMode('script');
    } else {
      setViewMode('manual');
    }
    // Only reset mode when switching to a different file tab.
  }, [relPath]);

  useEffect(() => {
    return () => {
      completionDisposableRef.current?.dispose();
      completionDisposableRef.current = null;
    };
  }, []);

  const staticIssues = useMemo(() => {
    if (!parsed.ok) return [];
    return validateTestCaseStatic(parsed.data, {
      file: relPath,
      knownKeywords: allKeywords.map((k) => k.name),
      objectIds: project?.objectIds,
      apiRequestIds: project?.apiRequestIds,
      checkpointIds: project?.checkpointIds,
      profileVariableNames: project?.profileVariables[selectedProfile],
    });
  }, [parsed, relPath, allKeywords, project, selectedProfile]);

  const errorCount = staticIssues.filter((i) => i.severity === 'error').length;
  const warningCount = staticIssues.filter((i) => i.severity === 'warning').length;
  const breakpoints = breakpointsByCase[relPath] ?? [];
  const isPausedHere = Boolean(parsed.ok && debugPaused && debugPaused.caseId === parsed.data.id);

  const updateCase = (updater: (tc: TestCase) => TestCase) => {
    if (!parsed.ok) return;
    const next = updater(parsed.data);
    onChange(`${JSON.stringify(next, null, 2)}\n`);
  };

  const openPythonExportModal = async () => {
    setCopiedPython(false);
    const loaded: Record<string, TestObject> = {};
    const api = window.skena;
    if (project && api) {
      const objPaths = collectObjectFilePaths(project.tree);
      await Promise.all(
        objPaths.map(async (objRelPath) => {
          try {
            const readRes = await api.readFile({
              projectDir: project.rootDir,
              relPath: objRelPath,
            });
            if (!readRes.ok || !readRes.data) return;
            const res = TestObjectSchema.safeParse(JSON.parse(readRes.data));
            if (res.success) loaded[res.data.id] = res.data;
          } catch {
            // Skip malformed object files
          }
        }),
      );
    }
    for (const tab of useIdeStore.getState().openTabs) {
      if (tab.relPath.endsWith('.obj.json')) {
        try {
          const res = TestObjectSchema.safeParse(JSON.parse(tab.content));
          if (res.success) loaded[res.data.id] = res.data;
        } catch {
          // Ignore unsaved invalid JSON tab
        }
      }
    }
    setExportedObjects(loaded);
    setShowPythonExport(true);
  };

  const pythonExportCode = useMemo(() => {
    if (!parsed.ok || !showPythonExport) return '';
    let effectiveCase = parsed.data;
    if ((viewMode === 'script' || parsed.data.mode === 'script') && parsed.data.script) {
      const converted = typeScriptToSteps(parsed.data.script);
      if (converted.ok && converted.steps.length > 0) {
        effectiveCase = { ...parsed.data, steps: converted.steps };
      }
    }
    return testCaseToPythonPlaywright(effectiveCase, exportedObjects, { style: pythonExportStyle });
  }, [parsed, showPythonExport, viewMode, exportedObjects, pythonExportStyle]);

  const pythonExportFilename = parsed.ok
    ? suggestedPythonFilename(parsed.data.name || parsed.data.id)
    : 'test_case.py';

  const copyPythonCode = async () => {
    if (!pythonExportCode) return;
    try {
      await navigator.clipboard.writeText(pythonExportCode);
      setCopiedPython(true);
      window.setTimeout(() => setCopiedPython(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const downloadPythonFile = () => {
    if (!pythonExportCode) return;
    const blob = new Blob([pythonExportCode], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = pythonExportFilename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const toggleSelectStep = (stepId: string) => {
    setSelectedStepIds((prev) =>
      prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId],
    );
  };

  const handleOpenScriptMode = () => {
    setSyncMessage(null);
    if (parsed.ok && (!parsed.data.script || parsed.data.mode === 'manual')) {
      const generated = stepsToTypeScript(parsed.data);
      updateCase((tc) => ({ ...tc, script: generated }));
    }
    setViewMode('script');
  };

  const handleSyncScriptToManual = () => {
    if (!parsed.ok) return;
    const src = parsed.data.script ?? stepsToTypeScript(parsed.data);
    const res = typeScriptToSteps(src);
    if (res.ok) {
      updateCase((tc) => ({ ...tc, mode: 'manual', steps: res.steps, script: src }));
      setSyncMessage({
        kind: 'ok',
        text: `Berhasil sinkron ${res.steps.length} step ke Manual Mode.`,
      });
      setViewMode('manual');
    } else {
      updateCase((tc) => ({ ...tc, mode: 'script', script: src }));
      setSyncMessage({
        kind: 'warn',
        text: `${res.error} Test Case diset ke mode eksekusi Script TypeScript langsung.`,
      });
    }
  };

  const handleRegenerateScriptFromManual = () => {
    if (!parsed.ok) return;
    const generated = stepsToTypeScript(parsed.data);
    updateCase((tc) => ({ ...tc, script: generated }));
    setSyncMessage({ kind: 'ok', text: 'Script TypeScript diperbarui dari Manual Mode.' });
  };

  const handleTsEditorMount: OnMount = (_editor, monaco) => {
    completionDisposableRef.current?.dispose();
    completionDisposableRef.current = monaco.languages.registerCompletionItemProvider(
      'typescript',
      {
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
            suggestions: allKeywords.map((kw) => {
              const argsPreview = kw.argNames.map((a) => `${a}: ''`).join(', ');
              return {
                label: kw.name,
                kind:
                  kw.category === 'custom'
                    ? monaco.languages.CompletionItemKind.Method
                    : monaco.languages.CompletionItemKind.Function,
                documentation: `[${kw.category}] ${kw.description} (${kw.argNames.join(', ')})`,
                insertText: `await step('${kw.name}', { ${argsPreview} });`,
                range,
              };
            }),
          };
        },
      },
    );
  };

  const addStep = () => {
    updateCase((tc) => ({
      ...tc,
      mode: 'manual',
      steps: [
        ...tc.steps,
        {
          id: `step-${tc.steps.length + 1}`,
          keyword: allKeywords[0]?.name ?? 'click',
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
      mode: 'manual',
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
      return { ...tc, mode: 'manual', steps };
    });
  };

  const removeStep = (index: number) => {
    updateCase((tc) => ({
      ...tc,
      mode: 'manual',
      steps: tc.steps.filter((_, i) => i !== index),
    }));
  };

  const currentScriptText = parsed.ok ? (parsed.data.script ?? stepsToTypeScript(parsed.data)) : '';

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
            onClick={() => {
              if (viewMode === 'script' && parsed.ok && parsed.data.mode === 'script') {
                handleSyncScriptToManual();
              } else {
                setViewMode('manual');
              }
            }}
          >
            <Table2 size={14} /> Manual Mode
          </button>
          <button
            className={`btn ${viewMode === 'script' ? 'btn-primary' : ''}`}
            onClick={handleOpenScriptMode}
          >
            <Code2 size={14} /> Script (TypeScript)
          </button>
          <button
            className={`btn ${viewMode === 'json' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('json')}
          >
            <FileJson size={14} /> JSON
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
              {viewMode === 'manual' && selectedStepIds.length > 0 && (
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
              <button
                className="btn"
                title="Export Test Case ini ke script Python Playwright (.py)"
                onClick={() => void openPythonExportModal()}
              >
                <Download size={13} /> Export Python (.py)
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

      {syncMessage && (
        <div
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            fontSize: 12,
            border: `1px solid ${syncMessage.kind === 'ok' ? 'var(--success)' : 'var(--warning)'}`,
            color: syncMessage.kind === 'ok' ? 'var(--success)' : 'var(--warning)',
          }}
        >
          {syncMessage.text}
        </div>
      )}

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

      {viewMode === 'json' || !parsed.ok ? (
        <div style={{ flex: 1, minHeight: 320, border: '1px solid var(--border)' }}>
          {!parsed.ok && (
            <div style={{ padding: 8, color: 'var(--danger)', fontSize: 12 }}>
              JSON tidak valid ({parsed.error}) — perbaiki di mode JSON.
            </div>
          )}
          <Editor
            height="100%"
            language="json"
            theme={settings.theme === 'dark' ? 'vs-dark' : 'light'}
            value={content}
            onChange={(val) => onChange(val ?? '')}
            options={{ minimap: { enabled: false }, fontSize: 13, tabSize: 2 }}
          />
        </div>
      ) : viewMode === 'script' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 320 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="badge running">
                Eksekusi: {parsed.data.mode === 'script' ? 'Script TypeScript' : 'Manual Mode'}
              </span>
              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                Edit kode TypeScript langsung — dukung <code>await step(...)</code>,{' '}
                <code>await callTestCase(...)</code>, <code>if/for/while/try</code>, dan Custom
                Keywords.
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn"
                title="Sinkronkan perubahan TypeScript balik ke tabel Manual Mode"
                onClick={handleSyncScriptToManual}
              >
                <ArrowLeftRight size={13} /> Sync ke Manual
              </button>
              <button
                className="btn"
                title="Generate ulang kode TypeScript dari tabel Manual Mode"
                onClick={handleRegenerateScriptFromManual}
              >
                <RefreshCw size={13} /> Dari Manual
              </button>
            </div>
          </div>
          <div style={{ flex: 1, minHeight: 300, border: '1px solid var(--border)' }}>
            <Editor
              height="100%"
              language="typescript"
              theme={settings.theme === 'dark' ? 'vs-dark' : 'light'}
              value={currentScriptText}
              onChange={(val) => {
                const nextScript = val ?? '';
                const syncRes = typeScriptToSteps(nextScript);
                updateCase((tc) => ({
                  ...tc,
                  mode: 'script',
                  script: nextScript,
                  ...(syncRes.ok ? { steps: syncRes.steps } : {}),
                }));
              }}
              onMount={handleTsEditorMount}
              options={{ minimap: { enabled: false }, fontSize: 13, tabSize: 2 }}
            />
          </div>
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
                <th style={{ width: 175 }}>Keyword</th>
                <th>Arguments</th>
                <th style={{ width: 165 }}>Description</th>
                <th style={{ width: 120 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {parsed.data.steps.map((step, idx) => {
                const kwMeta = allKeywords.find((k) => k.name === step.keyword);
                const argKeys = Array.from(
                  new Set([...(kwMeta?.argNames ?? []), ...Object.keys(step.args)]),
                );
                const hasBp = breakpoints.includes(step.id);
                const isSelected = selectedStepIds.includes(step.id);
                const isRowPaused = Boolean(isPausedHere && debugPaused?.stepId === step.id);
                const stepIssues = staticIssues.filter((i) => i.stepId === step.id);
                const stepHasError = stepIssues.some((i) => i.severity === 'error');
                const branches = getStepBranches(step.keyword);

                return (
                  <Fragment key={`${step.id}-${idx}`}>
                    <tr
                      draggable
                      onDragStart={(e) => {
                        setDragStepIdx(idx);
                        e.dataTransfer.setData('application/x-skena-step-index', String(idx));
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverIdx !== idx) setDragOverIdx(idx);
                      }}
                      onDragLeave={() => {
                        if (dragOverIdx === idx) setDragOverIdx(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverIdx(null);
                        const droppedObjectId = e.dataTransfer.getData(
                          'application/x-skena-object-id',
                        );
                        if (droppedObjectId) {
                          updateStep(idx, { args: { ...step.args, objectId: droppedObjectId } });
                          return;
                        }
                        const rawFrom = e.dataTransfer.getData('application/x-skena-step-index');
                        const fromIdx = rawFrom ? Number.parseInt(rawFrom, 10) : dragStepIdx;
                        setDragStepIdx(null);
                        if (
                          fromIdx !== null &&
                          !Number.isNaN(fromIdx) &&
                          fromIdx !== idx &&
                          fromIdx >= 0 &&
                          fromIdx < parsed.data.steps.length
                        ) {
                          updateCase((tc) => {
                            const nextSteps = [...tc.steps];
                            const [moved] = nextSteps.splice(fromIdx, 1);
                            if (moved) nextSteps.splice(idx, 0, moved);
                            return { ...tc, steps: nextSteps };
                          });
                        }
                      }}
                      onDragEnd={() => {
                        setDragStepIdx(null);
                        setDragOverIdx(null);
                      }}
                      style={{
                        outline: dragOverIdx === idx ? '2px dashed var(--accent)' : undefined,
                        background: isRowPaused
                          ? 'rgba(245, 158, 11, 0.18)'
                          : stepHasError
                            ? 'rgba(239, 68, 68, 0.08)'
                            : undefined,
                      }}
                    >
                      <td style={{ textAlign: 'center' }}>
                        <span
                          title="Drag untuk mengubah urutan step"
                          style={{
                            cursor: 'grab',
                            opacity: 0.5,
                            display: 'inline-flex',
                            verticalAlign: 'middle',
                            marginRight: 2,
                          }}
                        >
                          <GripVertical size={11} />
                        </span>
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
                          {allKeywords.map((kw) => (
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
                            const strVal =
                              rawVal === undefined
                                ? ''
                                : typeof rawVal === 'object'
                                  ? JSON.stringify(rawVal)
                                  : String(rawVal);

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

                            if (argKey === 'testCase' && project && project.testCases.length > 0) {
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
                                    <option value="">(pilih test case)</option>
                                    {project.testCases
                                      .filter((p) => p !== relPath)
                                      .map((tcPath) => (
                                        <option key={tcPath} value={tcPath}>
                                          {tcPath}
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
                            style={{
                              marginTop: 4,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 2,
                            }}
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
                          <button
                            className="btn-icon"
                            title="Naik"
                            onClick={() => moveStep(idx, -1)}
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            className="btn-icon"
                            title="Turun"
                            onClick={() => moveStep(idx, 1)}
                          >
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
                    {branches.length > 0 && (
                      <tr>
                        <td colSpan={8} style={{ padding: '4px 10px 10px' }}>
                          {branches.map((branch) => (
                            <NestedBranchEditor
                              key={branch.key}
                              branchLabel={branch.label}
                              steps={step[branch.key] ?? []}
                              allKeywords={allKeywords}
                              objectIds={project?.objectIds ?? []}
                              testCases={(project?.testCases ?? []).filter((p) => p !== relPath)}
                              onChange={(nextChildSteps) =>
                                updateStep(idx, { [branch.key]: nextChildSteps })
                              }
                            />
                          ))}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showPythonExport && parsed.ok && (
        <div className="modal-backdrop" onClick={() => setShowPythonExport(false)}>
          <div
            className="modal"
            style={{ width: 760, maxWidth: '94vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 12,
              }}
            >
              <h2 style={{ margin: 0 }}>Export Python Playwright ({pythonExportFilename})</h2>
              <button className="btn-icon" onClick={() => setShowPythonExport(false)}>
                <X size={16} />
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
                marginBottom: 10,
              }}
            >
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className={`btn ${pythonExportStyle === 'pytest' ? 'btn-primary' : ''}`}
                  onClick={() => setPythonExportStyle('pytest')}
                >
                  pytest-playwright (Recommended)
                </button>
                <button
                  className={`btn ${pythonExportStyle === 'standalone' ? 'btn-primary' : ''}`}
                  onClick={() => setPythonExportStyle('standalone')}
                >
                  Standalone (sync_playwright)
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn" onClick={() => void copyPythonCode()}>
                  {copiedPython ? <Check size={13} /> : <Copy size={13} />}
                  {copiedPython ? 'Tersalin' : 'Copy Code'}
                </button>
                <button className="btn btn-primary" onClick={downloadPythonFile}>
                  <Download size={13} /> Simpan .py
                </button>
              </div>
            </div>

            <div style={{ height: 380, border: '1px solid var(--border)', borderRadius: 6 }}>
              <Editor
                height="100%"
                language="python"
                theme={settings.theme === 'dark' ? 'vs-dark' : 'light'}
                value={pythonExportCode}
                options={{
                  readOnly: true,
                  minimap: { enabled: false },
                  fontSize: 13,
                  tabSize: 4,
                }}
              />
            </div>

            <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text-secondary)' }}>
              Cara jalankan:{' '}
              <code>
                {pythonExportStyle === 'pytest'
                  ? `pip install pytest-playwright && playwright install && pytest ${pythonExportFilename}`
                  : `pip install playwright && playwright install && python ${pythonExportFilename}`}
              </code>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

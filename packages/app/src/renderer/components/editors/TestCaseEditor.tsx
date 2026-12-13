import Editor, { type OnMount } from '@monaco-editor/react';
import { TestCaseSchema, type TestCase, type TestStep } from '@skena/schema';
import { ArrowDown, ArrowUp, Code2, Plus, Table2, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useIdeStore } from '../../store/useIdeStore.js';

interface Props {
  relPath: string;
  content: string;
  onChange: (next: string) => void;
}

export function TestCaseEditor({ content, onChange }: Props) {
  const { keywords, project, settings } = useIdeStore();
  const [viewMode, setViewMode] = useState<'manual' | 'script'>('manual');
  const completionDisposableRef = useRef<{ dispose: () => void } | null>(null);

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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6 }}>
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
        </div>

        {viewMode === 'manual' && parsed.ok && (
          <button className="btn btn-primary" onClick={addStep}>
            <Plus size={14} /> Add Step
          </button>
        )}
      </div>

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
                <th style={{ width: 32 }}>On</th>
                <th style={{ width: 90 }}>ID</th>
                <th style={{ width: 170 }}>Keyword</th>
                <th>Arguments</th>
                <th style={{ width: 180 }}>Description</th>
                <th style={{ width: 96 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {parsed.data.steps.map((step, idx) => {
                const kwMeta = keywords.find((k) => k.name === step.keyword);
                const argKeys = Array.from(
                  new Set([...(kwMeta?.argNames ?? []), ...Object.keys(step.args)]),
                );

                return (
                  <tr key={`${step.id}-${idx}`}>
                    <td>
                      <input
                        type="checkbox"
                        checked={step.enabled}
                        onChange={(e) => updateStep(idx, { enabled: e.target.checked })}
                      />
                    </td>
                    <td>
                      <input
                        style={{ width: '100%' }}
                        value={step.id}
                        onChange={(e) => updateStep(idx, { id: e.target.value })}
                      />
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
                        <button className="btn-icon" onClick={() => moveStep(idx, -1)}>
                          <ArrowUp size={13} />
                        </button>
                        <button className="btn-icon" onClick={() => moveStep(idx, 1)}>
                          <ArrowDown size={13} />
                        </button>
                        <button className="btn-icon" onClick={() => removeStep(idx)}>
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

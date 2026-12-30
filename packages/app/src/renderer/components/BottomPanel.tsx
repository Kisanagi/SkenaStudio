import { validateTestCaseStatic } from '@skena/core/validator';
import { TestCaseSchema } from '@skena/schema';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  StepForward,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { t } from '../lib/i18n.js';
import { useIdeStore } from '../store/useIdeStore.js';

function resolveWatchPath(
  expr: string,
  variables: Record<string, unknown>,
  profileVariables: Record<string, unknown>,
): { found: boolean; value: unknown } {
  const cleaned = expr.trim().replace(/^\$\{(.+)\}$/, '$1');
  if (!cleaned) return { found: false, value: undefined };

  const isGlobal = cleaned.startsWith('GlobalVariable.');
  const pathStr = isGlobal ? cleaned.slice('GlobalVariable.'.length) : cleaned;
  const parts = pathStr.split('.').filter(Boolean);
  let current: unknown = isGlobal ? profileVariables : variables;

  const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
  for (const part of parts) {
    if (
      !forbidden.has(part) &&
      current !== null &&
      typeof current === 'object' &&
      Object.prototype.hasOwnProperty.call(current, part)
    ) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return { found: false, value: undefined };
    }
  }
  return { found: true, value: current };
}

function formatVarValue(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function BottomPanel({
  collapsed = false,
  maximized = false,
  onToggleCollapse,
  onExpand,
  onToggleMaximize,
}: {
  collapsed?: boolean;
  maximized?: boolean;
  onToggleCollapse?: () => void;
  onExpand?: () => void;
  onToggleMaximize?: () => void;
} = {}) {
  const {
    settings,
    project,
    keywords,
    selectedProfile,
    openTabs,
    activeTabPath,
    bottomTab,
    setBottomTab,
    logs,
    stepStatuses,
    debugPaused,
    debugResume,
    debugStepOver,
    watchExpressions,
    addWatchExpression,
    removeWatchExpression,
    projectIssues,
    validateCurrentProject,
    openFile,
    healedSuggestions,
    acceptHealing,
    rejectHealing,
    activeReportHtml,
    activeReportRelPath,
    openActiveReportExternal,
    statusMessage,
  } = useIdeStore();
  const lang = settings.language;
  const [newWatch, setNewWatch] = useState('');

  // Merge disk-validated project issues with live unsaved issues for the active Test Case tab
  const allIssues = useMemo(() => {
    const activeTab = openTabs.find((tab) => tab.relPath === activeTabPath);
    if (!activeTab || !activeTab.relPath.endsWith('.tc.json')) {
      return projectIssues;
    }
    const others = projectIssues.filter((i) => i.file !== activeTab.relPath);
    try {
      const tc = TestCaseSchema.parse(JSON.parse(activeTab.content));
      const live = validateTestCaseStatic(tc, {
        file: activeTab.relPath,
        knownKeywords: [
          ...keywords.map((k) => k.name),
          ...(project?.customKeywords ?? []).map((k) => k.name),
        ],
        objectIds: project?.objectIds,
        apiRequestIds: project?.apiRequestIds,
        checkpointIds: project?.checkpointIds,
        profileVariableNames: project?.profileVariables[selectedProfile],
      });
      return [...live, ...others];
    } catch (err) {
      return [
        {
          severity: 'error' as const,
          file: activeTab.relPath,
          message: `JSON Test Case tidak valid: ${err instanceof Error ? err.message : String(err)}`,
        },
        ...others,
      ];
    }
  }, [projectIssues, openTabs, activeTabPath, keywords, project, selectedProfile]);

  const errorCount = allIssues.filter((i) => i.severity === 'error').length;

  const selectBottomTab = (
    tab: 'console' | 'steps' | 'variables' | 'problems' | 'healing' | 'report',
  ) => {
    setBottomTab(tab);
    onExpand?.();
  };

  return (
    <section className="bottom-panel">
      <div className="bottom-tabs">
        <button
          className={`bottom-tab ${bottomTab === 'console' ? 'active' : ''}`}
          onClick={() => selectBottomTab('console')}
        >
          {t(lang, 'console')} ({logs.length})
        </button>
        <button
          className={`bottom-tab ${bottomTab === 'steps' ? 'active' : ''}`}
          onClick={() => selectBottomTab('steps')}
        >
          {t(lang, 'stepStatus')} ({stepStatuses.length})
        </button>
        <button
          className={`bottom-tab ${bottomTab === 'variables' ? 'active' : ''}`}
          onClick={() => selectBottomTab('variables')}
        >
          {t(lang, 'variablesWatch')}
          {debugPaused ? ' ⏸' : ''}
        </button>
        <button
          className={`bottom-tab ${bottomTab === 'problems' ? 'active' : ''}`}
          onClick={() => selectBottomTab('problems')}
          style={{ color: errorCount > 0 ? 'var(--danger)' : undefined }}
        >
          {t(lang, 'problems')} ({allIssues.length})
        </button>
        <button
          className={`bottom-tab ${bottomTab === 'healing' ? 'active' : ''}`}
          onClick={() => selectBottomTab('healing')}
        >
          {t(lang, 'selfHealing')} ({healedSuggestions.length})
        </button>
        <button
          className={`bottom-tab ${bottomTab === 'report' ? 'active' : ''}`}
          onClick={() => selectBottomTab('report')}
        >
          {t(lang, 'reportViewer')}
        </button>
        {bottomTab === 'problems' && project && (
          <button
            className="btn"
            style={{ marginLeft: 8, padding: '2px 8px' }}
            onClick={() => void validateCurrentProject()}
          >
            <RefreshCw size={12} /> Validasi Ulang
          </button>
        )}
        {bottomTab === 'report' && activeReportRelPath && (
          <button
            className="btn"
            style={{ marginLeft: 8, padding: '2px 8px' }}
            onClick={() => void openActiveReportExternal()}
          >
            <ExternalLink size={12} /> {t(lang, 'openInBrowser')}
          </button>
        )}
        <div
          style={{
            marginLeft: 'auto',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            flexShrink: 0,
          }}
        >
          {statusMessage && (
            <span
              style={{
                fontSize: 11,
                color: 'var(--text-secondary)',
                maxWidth: 260,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={statusMessage}
            >
              {statusMessage}
            </span>
          )}
          {onToggleMaximize && (
            <button
              className="btn-icon"
              aria-label={maximized ? 'Kembalikan ukuran panel bawah' : 'Perbesar panel bawah'}
              title={maximized ? 'Kembalikan ukuran panel bawah' : 'Perbesar panel bawah'}
              onClick={onToggleMaximize}
            >
              {maximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          )}
          {onToggleCollapse && (
            <button
              className="btn-icon"
              aria-label={collapsed ? 'Buka panel bawah' : 'Perkecil panel bawah'}
              title={collapsed ? 'Buka panel bawah' : 'Perkecil panel bawah'}
              onClick={onToggleCollapse}
            >
              {collapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div
          key={bottomTab}
          className="bottom-content"
          style={{ padding: bottomTab === 'report' ? 0 : undefined }}
        >
          {bottomTab === 'console' && (
            <div>
              {logs.length === 0 && (
                <div style={{ color: 'var(--text-secondary)' }}>
                  Log eksekusi akan muncul di sini saat Test Suite atau Test Case dijalankan.
                </div>
              )}
              {logs.map((line, i) => (
                <div
                  key={i}
                  style={{
                    color:
                      line.level === 'error'
                        ? 'var(--danger)'
                        : line.level === 'pass'
                          ? 'var(--success)'
                          : line.level === 'warn'
                            ? 'var(--warning)'
                            : 'var(--text-primary)',
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)', marginRight: 8 }}>
                    [{line.timestamp}]
                  </span>
                  {line.text}
                </div>
              ))}
            </div>
          )}

          {bottomTab === 'steps' && (
            <table className="grid">
              <thead>
                <tr>
                  <th>Case</th>
                  <th>Step</th>
                  <th>Keyword</th>
                  <th>Status</th>
                  <th>Duration</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {stepStatuses.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ color: 'var(--text-secondary)' }}>
                      Belum ada step yang dijalankan.
                    </td>
                  </tr>
                )}
                {stepStatuses.map((s, idx) => (
                  <tr key={`${s.caseId}-${s.stepId}-${idx}`}>
                    <td>{s.caseId}</td>
                    <td>{s.stepId}</td>
                    <td>
                      <code>{s.keyword}</code>
                    </td>
                    <td>
                      <span className={`badge ${s.status}`}>{s.status.toUpperCase()}</span>
                    </td>
                    <td>{s.durationMs !== undefined ? `${s.durationMs} ms` : '…'}</td>
                    <td>{s.message ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {bottomTab === 'variables' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {debugPaused ? (
                  <>
                    <span className="badge running">
                      PAUSED: {debugPaused.stepId} ({debugPaused.keyword}) [{debugPaused.reason}]
                    </span>
                    <button className="btn btn-primary" onClick={() => void debugResume()}>
                      <Play size={12} /> {t(lang, 'resume')} (F8)
                    </button>
                    <button className="btn" onClick={() => void debugStepOver()}>
                      <StepForward size={12} /> {t(lang, 'stepOver')} (F10)
                    </button>
                  </>
                ) : (
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Pasang breakpoint (kolom BP) lalu klik <strong>Debug</strong> pada Test Case
                    untuk menginspeksi variabel lokal &amp; GlobalVariable saat eksekusi dijeda.
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  placeholder="Tambah watch (mis. baseUrl, GlobalVariable.baseUrl, user.name)"
                  value={newWatch}
                  onChange={(e) => setNewWatch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newWatch.trim()) {
                      addWatchExpression(newWatch);
                      setNewWatch('');
                    }
                  }}
                  style={{ width: 340 }}
                />
                <button
                  className="btn"
                  onClick={() => {
                    if (!newWatch.trim()) return;
                    addWatchExpression(newWatch);
                    setNewWatch('');
                  }}
                >
                  <Plus size={12} /> Watch
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>Watch List</div>
                  <table className="grid">
                    <thead>
                      <tr>
                        <th>Ekspresi</th>
                        <th>Nilai</th>
                        <th style={{ width: 28 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {watchExpressions.map((expr) => {
                        const res = debugPaused
                          ? resolveWatchPath(
                              expr,
                              debugPaused.variables,
                              debugPaused.profileVariables,
                            )
                          : { found: false, value: undefined };
                        return (
                          <tr key={expr}>
                            <td>
                              <code>{expr}</code>
                            </td>
                            <td>
                              {debugPaused ? (
                                res.found ? (
                                  <code>{formatVarValue(res.value)}</code>
                                ) : (
                                  <span style={{ color: 'var(--text-secondary)' }}>
                                    (undefined)
                                  </span>
                                )
                              ) : (
                                <span className="muted">-</span>
                              )}
                            </td>
                            <td>
                              <button
                                className="btn-icon"
                                title="Hapus watch"
                                onClick={() => removeWatchExpression(expr)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>Local / Runtime Variables</div>
                  <table className="grid">
                    <thead>
                      <tr>
                        <th>Variabel</th>
                        <th>Nilai</th>
                      </tr>
                    </thead>
                    <tbody>
                      {!debugPaused || Object.keys(debugPaused.variables).length === 0 ? (
                        <tr>
                          <td colSpan={2} style={{ color: 'var(--text-secondary)' }}>
                            {debugPaused ? '(kosong)' : 'Menunggu jeda debugger…'}
                          </td>
                        </tr>
                      ) : (
                        Object.entries(debugPaused.variables).map(([k, v]) => (
                          <tr key={k}>
                            <td>
                              <code>{k}</code>
                            </td>
                            <td>
                              <code>{formatVarValue(v)}</code>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>Profile / GlobalVariable</div>
                  <table className="grid">
                    <thead>
                      <tr>
                        <th>Variabel</th>
                        <th>Nilai</th>
                      </tr>
                    </thead>
                    <tbody>
                      {!debugPaused || Object.keys(debugPaused.profileVariables).length === 0 ? (
                        <tr>
                          <td colSpan={2} style={{ color: 'var(--text-secondary)' }}>
                            {debugPaused ? '(kosong)' : 'Menunggu jeda debugger…'}
                          </td>
                        </tr>
                      ) : (
                        Object.entries(debugPaused.profileVariables).map(([k, v]) => (
                          <tr key={k}>
                            <td>
                              <code>GlobalVariable.{k}</code>
                            </td>
                            <td>
                              <code>{formatVarValue(v)}</code>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {bottomTab === 'problems' && (
            <table className="grid">
              <thead>
                <tr>
                  <th style={{ width: 80 }}>Level</th>
                  <th style={{ width: 220 }}>File</th>
                  <th style={{ width: 90 }}>Step</th>
                  <th>Pesan</th>
                </tr>
              </thead>
              <tbody>
                {allIssues.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--success)' }}>
                      ✓ Tidak ada masalah statis ditemukan di proyek.
                    </td>
                  </tr>
                )}
                {allIssues.map((issue, idx) => (
                  <tr
                    key={`${issue.file}-${issue.stepId ?? ''}-${idx}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => void openFile(issue.file)}
                  >
                    <td>
                      <span
                        className={`badge ${issue.severity === 'error' ? 'failed' : 'running'}`}
                        style={
                          issue.severity === 'warning'
                            ? { background: 'rgba(245, 158, 11, 0.2)', color: 'var(--warning)' }
                            : undefined
                        }
                      >
                        {issue.severity.toUpperCase()}
                      </span>
                    </td>
                    <td>
                      <code>{issue.file}</code>
                    </td>
                    <td>{issue.stepId ?? '-'}</td>
                    <td>{issue.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {bottomTab === 'healing' && (
            <table className="grid">
              <thead>
                <tr>
                  <th>Object ID</th>
                  <th>Original (Gagal)</th>
                  <th>Saran Pengganti</th>
                  <th style={{ width: 170 }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {healedSuggestions.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--text-secondary)' }}>
                      Belum ada saran self-healing. Jika selector utama berubah saat Run, saran
                      perbaikan akan muncul di sini.
                    </td>
                  </tr>
                )}
                {healedSuggestions.map((h) => (
                  <tr key={h.id}>
                    <td>
                      <code>{h.objectId}</code>
                    </td>
                    <td>
                      <code>
                        {h.originalType}: {h.originalValue}
                      </code>
                    </td>
                    <td>
                      <code style={{ color: 'var(--success)' }}>
                        {h.healedType}: {h.healedValue}
                      </code>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-primary" onClick={() => void acceptHealing(h)}>
                          Terima
                        </button>
                        <button className="btn" onClick={() => rejectHealing(h.id)}>
                          Tolak
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {bottomTab === 'report' &&
            (activeReportHtml ? (
              <iframe
                title="Skena HTML Report"
                sandbox=""
                srcDoc={activeReportHtml}
                style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
              />
            ) : (
              <div style={{ padding: 12, color: 'var(--text-secondary)' }}>
                Jalankan Test Suite atau Test Case untuk melihat laporan HTML.
              </div>
            ))}
        </div>
      )}
    </section>
  );
}

import { ExternalLink } from 'lucide-react';
import { t } from '../lib/i18n.js';
import { useIdeStore } from '../store/useIdeStore.js';

export function BottomPanel() {
  const {
    settings,
    bottomTab,
    setBottomTab,
    logs,
    stepStatuses,
    healedSuggestions,
    acceptHealing,
    rejectHealing,
    activeReportHtml,
    activeReportRelPath,
    openActiveReportExternal,
    statusMessage,
  } = useIdeStore();
  const lang = settings.language;

  return (
    <section className="bottom-panel">
      <div className="bottom-tabs">
        <button
          className={`bottom-tab ${bottomTab === 'console' ? 'active' : ''}`}
          onClick={() => setBottomTab('console')}
        >
          {t(lang, 'console')} ({logs.length})
        </button>
        <button
          className={`bottom-tab ${bottomTab === 'steps' ? 'active' : ''}`}
          onClick={() => setBottomTab('steps')}
        >
          {t(lang, 'stepStatus')} ({stepStatuses.length})
        </button>
        <button
          className={`bottom-tab ${bottomTab === 'healing' ? 'active' : ''}`}
          onClick={() => setBottomTab('healing')}
        >
          {t(lang, 'selfHealing')} ({healedSuggestions.length})
        </button>
        <button
          className={`bottom-tab ${bottomTab === 'report' ? 'active' : ''}`}
          onClick={() => setBottomTab('report')}
        >
          {t(lang, 'reportViewer')}
        </button>
        {bottomTab === 'report' && activeReportRelPath && (
          <button
            className="btn"
            style={{ marginLeft: 8, padding: '2px 8px' }}
            onClick={() => void openActiveReportExternal()}
          >
            <ExternalLink size={12} /> {t(lang, 'openInBrowser')}
          </button>
        )}
        {statusMessage && (
          <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-secondary)' }}>
            {statusMessage}
          </span>
        )}
      </div>

      <div className="bottom-content" style={{ padding: bottomTab === 'report' ? 0 : undefined }}>
        {bottomTab === 'console' && (
          <div>
            {logs.length === 0 && (
              <div style={{ color: 'var(--text-secondary)' }}>
                Log eksekusi akan muncul di sini saat Test Suite dijalankan.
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
              Jalankan Test Suite atau pilih laporan dari Explorer untuk melihat report HTML.
            </div>
          ))}
      </div>
    </section>
  );
}

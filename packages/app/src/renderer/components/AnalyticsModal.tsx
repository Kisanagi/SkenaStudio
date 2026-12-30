import { Activity, AlertTriangle, BarChart3, Clock, RefreshCw, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AnalyticsSummaryDto } from '../../shared/ipc.js';
import { useIdeStore } from '../store/useIdeStore.js';

export function AnalyticsModal() {
  const { project, setShowAnalyticsModal } = useIdeStore();
  const [data, setData] = useState<AnalyticsSummaryDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishMsg, setPublishMsg] = useState<string | null>(null);

  const loadAnalytics = async () => {
    if (!project || !window.skena) return;
    setLoading(true);
    try {
      const res = await window.skena.getProjectAnalytics(project.rootDir);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics();
  }, [project?.rootDir]);

  const handlePublishLatest = async () => {
    if (!project || !window.skena || isPublishing) return;
    setIsPublishing(true);
    setPublishMsg('Mengirim laporan terbaru ke tracker...');
    try {
      const res = await window.skena.publishToTracker({ projectDir: project.rootDir });
      setPublishMsg(res.ok ? `✓ ${res.data ?? 'Terkirim'}` : `✗ ${res.error}`);
    } finally {
      setIsPublishing(false);
    }
  };

  const trend = data?.recentTrend ?? [];

  return (
    <div className="modal-backdrop" onClick={() => setShowAnalyticsModal(false)}>
      <div
        className="modal"
        style={{ width: 920, maxHeight: '88vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
          }}
        >
          <h2 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <BarChart3 size={18} /> Analytics & Flaky Test Dashboard
          </h2>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn"
              disabled={isPublishing}
              onClick={() => void handlePublishLatest()}
            >
              <Send size={13} /> {isPublishing ? 'Mengirim…' : 'Kirim ke Tracker'}
            </button>
            <button className="btn" disabled={loading} onClick={() => void loadAnalytics()}>
              <RefreshCw size={13} /> Refresh
            </button>
            <button
              className="btn-icon"
              aria-label="Tutup"
              onClick={() => setShowAnalyticsModal(false)}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {publishMsg && (
          <div style={{ marginBottom: 10, fontSize: 12, color: 'var(--accent)' }}>{publishMsg}</div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 10,
            marginBottom: 16,
          }}
        >
          <div
            className="field"
            style={{ background: 'var(--bg-elevated)', padding: 12, borderRadius: 6, margin: 0 }}
          >
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Total Eksekusi</span>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{data?.totalRuns ?? 0}</div>
          </div>
          <div
            className="field"
            style={{ background: 'var(--bg-elevated)', padding: 12, borderRadius: 6, margin: 0 }}
          >
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              Pass Rate Keseluruhan
            </span>
            <div
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: (data?.overallPassRate ?? 0) >= 80 ? 'var(--success)' : 'var(--warning)',
              }}
            >
              {data?.overallPassRate ?? 0}%
            </div>
          </div>
          <div
            className="field"
            style={{ background: 'var(--bg-elevated)', padding: 12, borderRadius: 6, margin: 0 }}
          >
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              Rata-rata Durasi Run
            </span>
            <div style={{ fontSize: 22, fontWeight: 700 }}>
              {((data?.averageRunDurationMs ?? 0) / 1000).toFixed(2)}s
            </div>
          </div>
          <div
            className="field"
            style={{ background: 'var(--bg-elevated)', padding: 12, borderRadius: 6, margin: 0 }}
          >
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Test Case Flaky</span>
            <div
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: (data?.flakyCases.length ?? 0) > 0 ? 'var(--danger)' : 'var(--success)',
              }}
            >
              {data?.flakyCases.length ?? 0}
            </div>
          </div>
        </div>

        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: 6,
            padding: 12,
            marginBottom: 16,
          }}
        >
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <Activity size={14} /> Tren Pass Rate ({trend.length} run terakhir)
          </strong>
          {trend.length === 0 ? (
            <div style={{ color: 'var(--text-secondary)', fontSize: 12, padding: '12px 0' }}>
              Belum ada riwayat laporan di folder <code>Reports/</code>. Jalankan Test Suite untuk
              melihat grafik tren.
            </div>
          ) : (
            <svg
              viewBox="0 0 600 130"
              style={{ width: '100%', height: 130, display: 'block', marginTop: 6 }}
            >
              <line x1="0" y1="110" x2="600" y2="110" stroke="var(--border)" strokeWidth="1" />
              <line
                x1="0"
                y1="10"
                x2="600"
                y2="10"
                stroke="var(--border)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              {trend.map((pt, idx) => {
                const barW = Math.max(8, Math.floor(580 / Math.max(trend.length, 1)) - 4);
                const x = 10 + idx * (barW + 4);
                const h = Math.max(4, Math.round((pt.passRate / 100) * 96));
                const y = 110 - h;
                const fill =
                  pt.passRate === 100 ? '#12B76A' : pt.passRate >= 70 ? '#F59E0B' : '#EF4444';
                return (
                  <g key={pt.runId}>
                    <rect x={x} y={y} width={barW} height={h} rx="3" fill={fill}>
                      <title>{`${pt.suiteName} (${pt.runId}): ${pt.passRate}% (${pt.passed}/${pt.total}), ${pt.durationMs}ms`}</title>
                    </rect>
                    <text
                      x={x + barW / 2}
                      y={124}
                      textAnchor="middle"
                      fontSize="9"
                      fill="var(--text-secondary)"
                    >
                      {idx + 1}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div>
            <strong
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 6 }}
            >
              <AlertTriangle size={14} /> Deteksi Flaky Test
            </strong>
            <table className="grid">
              <thead>
                <tr>
                  <th>Test Case</th>
                  <th style={{ width: 70 }}>Pass/Fail</th>
                  <th style={{ width: 85 }}>Flakiness</th>
                </tr>
              </thead>
              <tbody>
                {(data?.flakyCases.length ?? 0) === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ color: 'var(--text-secondary)' }}>
                      Tidak ada test flaky terdeteksi 🎉
                    </td>
                  </tr>
                ) : (
                  data?.flakyCases.map((fc) => (
                    <tr key={fc.caseName}>
                      <td>{fc.caseName}</td>
                      <td>
                        {fc.passes}/{fc.fails}
                      </td>
                      <td>
                        <span className="badge failed">{fc.flakinessScore}%</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div>
            <strong
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 6 }}
            >
              <Clock size={14} /> Test Case Terlambat (Avg Duration)
            </strong>
            <table className="grid">
              <thead>
                <tr>
                  <th>Test Case</th>
                  <th style={{ width: 60 }}>Runs</th>
                  <th style={{ width: 90 }}>Rata-rata</th>
                </tr>
              </thead>
              <tbody>
                {(data?.slowestCases.length ?? 0) === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ color: 'var(--text-secondary)' }}>
                      Belum ada data durasi.
                    </td>
                  </tr>
                ) : (
                  data?.slowestCases.slice(0, 8).map((sc) => (
                    <tr key={sc.caseName}>
                      <td>{sc.caseName}</td>
                      <td>{sc.runs}</td>
                      <td>{sc.avgDurationMs} ms</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

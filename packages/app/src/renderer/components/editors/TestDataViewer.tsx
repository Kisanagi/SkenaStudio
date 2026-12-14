import { RefreshCw, Search, Table } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useIdeStore } from '../../store/useIdeStore.js';

interface Props {
  relPath: string;
  content: string;
  onChange: (next: string) => void;
}

export function TestDataViewer({ relPath, content, onChange }: Props) {
  const { project } = useIdeStore();
  const isCsv = relPath.toLowerCase().endsWith('.csv');
  const [mode, setMode] = useState<'table' | 'raw'>('table');
  const [sheetName, setSheetName] = useState('');
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [totalRows, setTotalRows] = useState(0);

  const loadPreview = async () => {
    if (!project || !window.skena) return;
    setLoading(true);
    setError(null);
    const res = await window.skena.readTestData({
      projectDir: project.rootDir,
      relPath,
      sheetName: sheetName.trim() || undefined,
    });
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      setColumns([]);
      setRows([]);
      setTotalRows(0);
      return;
    }
    setColumns(res.columns);
    setRows(res.rows);
    setTotalRows(res.totalRows);
  };

  useEffect(() => {
    void loadPreview();
  }, [project?.rootDir, relPath, mode]);

  const filteredRows = filter.trim()
    ? rows.filter((r) =>
        Object.values(r).some((v) =>
          String(v ?? '')
            .toLowerCase()
            .includes(filter.trim().toLowerCase()),
        ),
      )
    : rows;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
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
          <Table size={16} />
          <strong>{relPath}</strong>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            ({totalRows} baris · {columns.length} kolom)
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {!isCsv && (
            <input
              placeholder="Sheet name (opsional)"
              value={sheetName}
              onChange={(e) => setSheetName(e.target.value)}
              style={{ width: 150 }}
            />
          )}
          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <Search size={12} style={{ position: 'absolute', left: 8, opacity: 0.6 }} />
            <input
              placeholder="Filter baris..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={{ paddingLeft: 26, width: 170 }}
            />
          </div>
          <button className="btn" onClick={() => void loadPreview()} disabled={loading}>
            <RefreshCw size={12} /> Reload
          </button>
          {isCsv && (
            <>
              <button
                className={`btn ${mode === 'table' ? 'btn-primary' : ''}`}
                onClick={() => setMode('table')}
              >
                Tabel
              </button>
              <button
                className={`btn ${mode === 'raw' ? 'btn-primary' : ''}`}
                onClick={() => setMode('raw')}
              >
                Edit CSV
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div style={{ color: 'var(--danger)', fontSize: 12 }}>Gagal memuat data: {error}</div>
      )}

      {mode === 'raw' && isCsv ? (
        <textarea
          value={content}
          onChange={(e) => onChange(e.target.value)}
          style={{
            flex: 1,
            minHeight: 320,
            fontFamily: 'monospace',
            fontSize: 13,
            padding: 10,
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border)',
            borderRadius: 6,
          }}
        />
      ) : (
        <div
          style={{ overflow: 'auto', flex: 1, border: '1px solid var(--border)', borderRadius: 6 }}
        >
          <table className="grid" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th style={{ width: 44 }}>#</th>
                {columns.map((col) => (
                  <th key={col} title={`Gunakan \${${col}} di Test Case`}>
                    <code>{col}</code>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, idx) => (
                <tr key={idx}>
                  <td style={{ color: 'var(--text-secondary)' }}>{idx + 1}</td>
                  {columns.map((col) => (
                    <td key={col}>{String(row[col] ?? '')}</td>
                  ))}
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td
                    colSpan={Math.max(1, columns.length + 1)}
                    style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 16 }}
                  >
                    {loading ? 'Memuat data...' : 'Tidak ada baris data.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
        Tip: Bind file ini di <strong>Test Suite Editor → Data-Driven Binding (CSV / Excel)</strong>{' '}
        atau referensikan kolom secara langsung dengan <code>{'${namaKolom}'}</code>.
      </div>
    </div>
  );
}

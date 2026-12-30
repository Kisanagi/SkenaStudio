import { FileSearch, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SearchMatch } from '../../shared/ipc.js';
import { useIdeStore } from '../store/useIdeStore.js';

export function SearchModal() {
  const { project, searchInitialQuery, searchMode, setShowSearchModal, openFile } = useIdeStore();
  const [query, setQuery] = useState(searchInitialQuery);
  const [results, setResults] = useState<SearchMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const runSearch = async (q: string) => {
    if (!project || !window.skena || !q.trim()) {
      setResults([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    const hits =
      searchMode === 'usages'
        ? await window.skena.findUsages({ projectDir: project.rootDir, query: q.trim() })
        : await window.skena.searchProject({ projectDir: project.rootDir, query: q.trim() });
    setResults(hits);
    setLoading(false);
    setSearched(true);
  };

  useEffect(() => {
    setQuery(searchInitialQuery);
    if (searchInitialQuery.trim()) {
      void runSearch(searchInitialQuery);
    }
  }, [searchInitialQuery, searchMode]);

  return (
    <div className="modal-backdrop" onClick={() => setShowSearchModal(false)}>
      <div
        className="modal"
        style={{ width: 680, maxHeight: '80vh', display: 'flex', flexDirection: 'column', gap: 12 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <FileSearch size={18} />
            {searchMode === 'usages'
              ? 'Find Usages (Referensi di Proyek)'
              : 'Global Search (Ctrl+Shift+F)'}
          </h3>
          <button className="btn-icon" aria-label="Tutup" onClick={() => setShowSearchModal(false)}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <input
            autoFocus
            style={{ flex: 1 }}
            placeholder="Cari keyword, objectId, variable, URL, atau teks di seluruh proyek..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void runSearch(query);
              if (e.key === 'Escape') setShowSearchModal(false);
            }}
          />
          <button
            className="btn btn-primary"
            disabled={loading || !query.trim()}
            onClick={() => void runSearch(query)}
          >
            <Search size={14} /> Cari
          </button>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          {loading
            ? 'Mencari di seluruh file proyek...'
            : searched
              ? `Ditemukan ${results.length} kecocokan`
              : 'Ketik kata kunci lalu tekan Enter.'}
        </div>

        <div
          style={{
            overflowY: 'auto',
            flex: 1,
            border: '1px solid var(--border)',
            borderRadius: 6,
            maxHeight: 380,
          }}
        >
          {results.map((hit, idx) => (
            <div
              key={`${hit.relPath}:${hit.line}:${idx}`}
              className="tree-row"
              style={{
                padding: '7px 10px',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 2,
              }}
              onClick={() => {
                void openFile(hit.relPath);
                setShowSearchModal(false);
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 600 }}>
                {hit.relPath}{' '}
                <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>
                  : baris {hit.line}
                </span>
              </div>
              <code
                style={{
                  fontSize: 11,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '100%',
                }}
              >
                {hit.preview}
              </code>
            </div>
          ))}
          {searched && !loading && results.length === 0 && (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-secondary)' }}>
              Tidak ditemukan kecocokan untuk &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { Blocks, CheckCircle2, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PluginCatalogItemDto } from '../../shared/ipc.js';
import { useIdeStore } from '../store/useIdeStore.js';

export function PluginManagerModal() {
  const { project, setShowPluginsModal, refreshProject, openFile } = useIdeStore();
  const [catalog, setCatalog] = useState<PluginCatalogItemDto[]>([]);
  const [newPluginSpec, setNewPluginSpec] = useState('');
  const [starterName, setStarterName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const projectPlugins = project?.config.plugins ?? [];

  useEffect(() => {
    void window.skena?.listPluginCatalog().then(setCatalog);
  }, []);

  const savePlugins = async (next: string[]) => {
    if (!project || !window.skena || isSaving) return;
    setIsSaving(true);
    try {
      const res = await window.skena.updateProjectPlugins({
        projectDir: project.rootDir,
        plugins: next,
      });
      if (res.ok) {
        setMessage('Daftar plugin proyek diperbarui di project.json.');
        await refreshProject();
      } else {
        setMessage(`Gagal menyimpan plugin: ${res.error}`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddPlugin = async () => {
    const spec = newPluginSpec.trim();
    if (!spec || projectPlugins.includes(spec)) return;
    await savePlugins([...projectPlugins, spec]);
    setNewPluginSpec('');
  };

  const handleRemovePlugin = async (spec: string) => {
    await savePlugins(projectPlugins.filter((p) => p !== spec));
  };

  const handleCreateStarter = async () => {
    if (!project || !window.skena || !starterName.trim() || isSaving) return;
    setIsSaving(true);
    try {
      const res = await window.skena.createStarterPlugin({
        projectDir: project.rootDir,
        name: starterName.trim(),
      });
      if (res.ok && res.data) {
        const next = projectPlugins.includes(res.data)
          ? projectPlugins
          : [...projectPlugins, res.data];
        await window.skena.updateProjectPlugins({
          projectDir: project.rootDir,
          plugins: next,
        });
        await refreshProject();
        setStarterName('');
        await openFile(res.data);
        setShowPluginsModal(false);
      } else if (!res.ok) {
        setMessage(`Gagal membuat starter plugin: ${res.error}`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowPluginsModal(false)}>
      <div
        className="modal"
        style={{ width: 820, maxHeight: '86vh', overflowY: 'auto' }}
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
            <Blocks size={18} /> Skena Plugin SDK & Marketplace
          </h2>
          <button
            className="btn-icon"
            aria-label="Tutup"
            onClick={() => setShowPluginsModal(false)}
          >
            <X size={16} />
          </button>
        </div>

        {message && (
          <div style={{ marginBottom: 10, fontSize: 12, color: 'var(--accent)' }}>{message}</div>
        )}

        <strong style={{ display: 'block', marginBottom: 8 }}>
          Official Built-in Plugins ({catalog.length})
        </strong>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            marginBottom: 16,
          }}
        >
          {catalog.map((item) => (
            <div
              key={item.id}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: 10,
                background: 'var(--bg-elevated)',
              }}
            >
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <strong style={{ fontSize: 13 }}>{item.name}</strong>
                <span
                  className="badge passed"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <CheckCircle2 size={11} /> Active ({item.keywordsCount} kw)
                </span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                <code>{item.id}</code>: {item.description}
              </div>
            </div>
          ))}
        </div>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginBottom: 14 }}>
          <strong style={{ display: 'block', marginBottom: 8 }}>
            Plugin Eksternal & Lokal di Proyek (project.json → plugins)
          </strong>
          <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
            <input
              style={{ flex: 1 }}
              placeholder="Nama paket npm (cth: skena-plugin-kafka) atau path lokal (cth: Plugins/my-plugin.ts)"
              value={newPluginSpec}
              onChange={(e) => setNewPluginSpec(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAddPlugin();
              }}
            />
            <button
              className="btn btn-primary"
              disabled={isSaving || !newPluginSpec.trim()}
              onClick={() => void handleAddPlugin()}
            >
              <Plus size={13} /> Tambah
            </button>
          </div>

          {projectPlugins.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
              Belum ada plugin tambahan terdaftar di proyek ini.
            </div>
          ) : (
            <table className="grid">
              <thead>
                <tr>
                  <th>Plugin Specifier / Path</th>
                  <th style={{ width: 64 }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {projectPlugins.map((spec) => (
                  <tr key={spec}>
                    <td>
                      <code>{spec}</code>
                    </td>
                    <td>
                      <button
                        className="btn-icon"
                        title="Hapus dari project.json"
                        onClick={() => void handleRemovePlugin(spec)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <Plus size={14} /> Buat Starter Plugin Baru (TypeScript SDK)
          </strong>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              style={{ flex: 1 }}
              placeholder="Nama plugin baru (cth: Payment Helpers)"
              value={starterName}
              onChange={(e) => setStarterName(e.target.value)}
            />
            <button
              className="btn btn-primary"
              disabled={isSaving || !starterName.trim()}
              onClick={() => void handleCreateStarter()}
            >
              <Plus size={13} /> {isSaving ? 'Membuat…' : 'Scaffold & Register'}
            </button>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 6 }}>
            Panduan lengkap membuat dan mempublikasikan plugin komunitas tersedia di{' '}
            <code>docs/plugin-sdk.md</code>.
          </div>
        </div>
      </div>
    </div>
  );
}

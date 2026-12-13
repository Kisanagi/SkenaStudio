import { FolderOpen, FolderPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { t } from '../lib/i18n.js';
import { useIdeStore } from '../store/useIdeStore.js';
import { SkenaLogo } from './SkenaLogo.js';

export function WelcomeModal() {
  const { settings, project, openProject, createProject, setShowWelcomeModal } = useIdeStore();
  const lang = settings.language;
  const [newProjectName, setNewProjectName] = useState('My Automation Project');
  const [newProjectDir, setNewProjectDir] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpenFolder = async () => {
    setError(null);
    if (!window.skena) {
      setError('Preload bridge tidak tersedia. Coba restart aplikasi.');
      return;
    }
    try {
      const dir = await window.skena.pickDirectory();
      if (!dir) return;
      setBusy(true);
      const err = await openProject(dir);
      if (err) setError(err);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleBrowseNewDir = async () => {
    setError(null);
    if (!window.skena) {
      setError('Preload bridge tidak tersedia. Coba restart aplikasi.');
      return;
    }
    try {
      const dir = await window.skena.pickDirectory();
      if (dir) setNewProjectDir(dir);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleCreateProject = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!window.skena) {
      setError('Preload bridge tidak tersedia. Coba restart aplikasi.');
      return;
    }

    try {
      let targetDir = newProjectDir.trim();
      if (!targetDir) {
        const picked = await window.skena.pickDirectory();
        if (!picked) return;
        targetDir = picked;
        setNewProjectDir(picked);
      }

      setBusy(true);
      const err = await createProject(targetDir, newProjectName.trim() || 'Skena Project');
      if (err) setError(err);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <SkenaLogo size={34} />
          <h2 style={{ margin: 0 }}>{t(lang, 'welcomeTitle')}</h2>
        </div>
        <p style={{ color: 'var(--text-secondary)', marginTop: 0 }}>{t(lang, 'welcomeSubtitle')}</p>

        {error && (
          <div style={{ color: 'var(--danger)', marginBottom: 12, fontSize: 12 }}>{error}</div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void handleOpenFolder()}
          >
            <FolderOpen size={14} /> {t(lang, 'openProjectFolder')}
          </button>
          {project && (
            <button className="btn" onClick={() => setShowWelcomeModal(false)}>
              {t(lang, 'close')}
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => void handleCreateProject(e)}
          style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginBottom: 16 }}
        >
          <div className="field">
            <label>{t(lang, 'newProjectName')}</label>
            <input
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="Contoh: Test Web Toko"
              disabled={busy}
            />
          </div>

          <div className="field">
            <label>{t(lang, 'newProjectLocation')}</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={newProjectDir}
                onChange={(e) => setNewProjectDir(e.target.value)}
                placeholder="D:\proyek-test-baru"
                style={{ flex: 1 }}
                disabled={busy}
              />
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => void handleBrowseNewDir()}
              >
                {t(lang, 'pickFolder')}
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={busy}>
            <FolderPlus size={14} /> {busy ? t(lang, 'creating') : t(lang, 'createProject')}
          </button>
        </form>

        {settings.recentProjects.length > 0 && (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
              {t(lang, 'recentProjects')}
            </div>
            {settings.recentProjects.map((dir) => (
              <div
                key={dir}
                className="tree-row"
                style={{ borderRadius: 4 }}
                onClick={async () => {
                  const err = await openProject(dir);
                  if (err) setError(err);
                }}
              >
                <FolderOpen size={14} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{dir}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

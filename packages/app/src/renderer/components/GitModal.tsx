import { GitBranch, GitCommitHorizontal, Minus, Plus, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { GitStatusResponse } from '../../shared/ipc.js';
import { useIdeStore } from '../store/useIdeStore.js';

export function GitModal() {
  const { project, setShowGitModal } = useIdeStore();
  const [status, setStatus] = useState<GitStatusResponse | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | undefined>(undefined);
  const [diffText, setDiffText] = useState('');
  const [commitMsg, setCommitMsg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!project || !window.skena) return;
    setError(null);
    const res = await window.skena.gitStatus(project.rootDir);
    setStatus(res);
  }, [project]);

  const loadDiff = useCallback(
    async (filePath?: string) => {
      if (!project || !window.skena) return;
      setSelectedFile(filePath);
      const res = await window.skena.gitDiff({ projectDir: project.rootDir, filePath });
      if (res.ok) setDiffText(res.data ?? '');
    },
    [project],
  );

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleInit = async () => {
    if (!project || !window.skena) return;
    const res = await window.skena.gitInit(project.rootDir);
    if (!res.ok) setError(res.error);
    else {
      setInfo('Git repository initialized.');
      await loadStatus();
    }
  };

  const handleStage = async (paths: string[]) => {
    if (!project || !window.skena) return;
    const res = await window.skena.gitStage({ projectDir: project.rootDir, paths });
    if (!res.ok) setError(res.error);
    await loadStatus();
    await loadDiff(selectedFile);
  };

  const handleUnstage = async (paths: string[]) => {
    if (!project || !window.skena) return;
    const res = await window.skena.gitUnstage({ projectDir: project.rootDir, paths });
    if (!res.ok) setError(res.error);
    await loadStatus();
    await loadDiff(selectedFile);
  };

  const handleCommit = async () => {
    if (!project || !window.skena || !commitMsg.trim()) return;
    setError(null);
    setInfo(null);
    const res = await window.skena.gitCommit({
      projectDir: project.rootDir,
      message: commitMsg.trim(),
    });
    if (!res.ok) {
      setError(res.error);
    } else {
      setCommitMsg('');
      setDiffText('');
      setInfo('Commit berhasil dibuat.');
      await loadStatus();
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ width: 820 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <GitBranch size={16} /> Git Source Control
            {status?.isRepo && (
              <span className="badge running" style={{ fontSize: 11 }}>
                {status.branch}
              </span>
            )}
          </h2>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn" onClick={() => void loadStatus()}>
              <RefreshCw size={13} /> Refresh
            </button>
            <button className="btn" onClick={() => setShowGitModal(false)}>
              Tutup
            </button>
          </div>
        </div>

        {error && <div style={{ color: 'var(--danger)', marginBottom: 8 }}>{error}</div>}
        {info && <div style={{ color: 'var(--success)', marginBottom: 8 }}>{info}</div>}

        {!status?.isRepo ? (
          <div style={{ padding: 16, textAlign: 'center' }}>
            <p style={{ color: 'var(--text-secondary)' }}>
              Folder proyek ini belum menjadi repositori Git.
            </p>
            <button className="btn btn-primary" onClick={() => void handleInit()}>
              <GitBranch size={14} /> Initialize Git Repository
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <strong>Changes ({status.files.length})</strong>
                {status.files.length > 0 && (
                  <button
                    className="btn"
                    onClick={() => void handleStage(status.files.map((f) => f.path))}
                  >
                    Stage All
                  </button>
                )}
              </div>

              <div
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  maxHeight: 280,
                  overflowY: 'auto',
                }}
              >
                {status.files.length === 0 && (
                  <div style={{ padding: 10, color: 'var(--text-secondary)' }}>
                    Working tree bersih.
                  </div>
                )}
                {status.files.map((f) => {
                  const isStaged = f.indexStatus !== ' ' && f.indexStatus !== '?';
                  return (
                    <div
                      key={f.path}
                      className={`tree-row ${selectedFile === f.path ? 'active' : ''}`}
                      style={{ justifyContent: 'space-between' }}
                      onClick={() => void loadDiff(f.path)}
                    >
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <code>
                          {f.indexStatus}
                          {f.worktreeStatus}
                        </code>{' '}
                        {f.path}
                      </span>
                      {isStaged ? (
                        <button
                          className="btn-icon"
                          title="Unstage"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleUnstage([f.path]);
                          }}
                        >
                          <Minus size={13} />
                        </button>
                      ) : (
                        <button
                          className="btn-icon"
                          title="Stage"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleStage([f.path]);
                          }}
                        >
                          <Plus size={13} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="field" style={{ marginBottom: 0 }}>
                <label>Commit Message</label>
                <input
                  value={commitMsg}
                  onChange={(e) => setCommitMsg(e.target.value)}
                  placeholder="test: add login regression suite"
                />
              </div>
              <button
                className="btn btn-primary"
                disabled={!commitMsg.trim()}
                onClick={() => void handleCommit()}
              >
                <GitCommitHorizontal size={14} /> Commit Staged
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong>Diff {selectedFile ? `— ${selectedFile}` : ''}</strong>
              <pre
                style={{
                  margin: 0,
                  padding: 10,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  height: 360,
                  overflow: 'auto',
                  fontSize: 11,
                  lineHeight: 1.45,
                }}
              >
                {diffText
                  ? diffText.split('\n').map((line, i) => (
                      <div
                        key={i}
                        style={{
                          color: line.startsWith('+')
                            ? 'var(--success)'
                            : line.startsWith('-')
                              ? 'var(--danger)'
                              : line.startsWith('@@')
                                ? 'var(--accent)'
                                : 'var(--text-primary)',
                        }}
                      >
                        {line}
                      </div>
                    ))
                  : 'Pilih file di sebelah kiri untuk melihat diff.'}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

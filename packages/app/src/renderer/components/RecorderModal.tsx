import {
  ArrowDown,
  ArrowUp,
  CircleDot,
  Crosshair,
  Pause,
  Play,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RecordedStep, SpiedElement } from '../../shared/ipc.js';
import { useIdeStore } from '../store/useIdeStore.js';

export function RecorderModal() {
  const {
    project,
    selectedBrowser,
    recorderModalMode,
    repickTarget,
    openTabs,
    setRecorderModalMode,
    refreshProject,
    openFile,
    updateTabContent,
  } = useIdeStore();

  const [url, setUrl] = useState('http://127.0.0.1:4173');
  const [caseName, setCaseName] = useState('Recorded Test Case');
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [mode, setMode] = useState<'record' | 'spy'>(recorderModalMode ?? 'record');
  const [steps, setSteps] = useState<RecordedStep[]>([]);
  const [spied, setSpied] = useState<SpiedElement[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const api = window.skena;
    if (!api) return;
    return api.onRecorderEvent((ev) => {
      if (ev.type === 'status') {
        setActive(true);
        setPaused(ev.mode === 'paused');
        if (ev.mode === 'record' || ev.mode === 'spy') setMode(ev.mode);
      } else if (ev.type === 'step') {
        setSteps((prev) => [...prev, ev.step]);
      } else if (ev.type === 'spy') {
        setSpied((prev) => [ev.element, ...prev]);
      } else if (ev.type === 'error') {
        setError(ev.message);
      } else if (ev.type === 'closed') {
        setActive(false);
        setPaused(false);
      }
    });
  }, []);

  const handleStart = async () => {
    setError(null);
    setInfo(null);
    const res = await window.skena?.startRecorder({
      url,
      browser: selectedBrowser,
      mode,
    });
    if (res && !res.ok) {
      setError(res.error);
    } else {
      setActive(true);
      setPaused(false);
    }
  };

  const handlePauseToggle = async () => {
    const cmd = paused ? 'resume' : 'pause';
    await window.skena?.sendRecorderCommand(cmd);
    setPaused(!paused);
  };

  const handleSwitchMode = async (next: 'record' | 'spy') => {
    setMode(next);
    if (active) {
      await window.skena?.sendRecorderCommand(next === 'spy' ? 'mode:spy' : 'mode:record');
    }
  };

  const handleStop = async () => {
    await window.skena?.sendRecorderCommand('stop');
    setActive(false);
    setPaused(false);
  };

  const moveStep = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const item = next[idx]!;
      next[idx] = next[target]!;
      next[target] = item;
      return next;
    });
  };

  const updateStepDesc = (idx: number, description: string) => {
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, description } : s)));
  };

  const removeStep = (idx: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveRecording = async () => {
    if (!project || steps.length === 0) return;
    setError(null);
    const res = await window.skena?.saveRecording({
      projectDir: project.rootDir,
      caseName: caseName.trim() || 'Recorded Test Case',
      steps,
    });
    if (res && !res.ok) {
      setError(res.error);
      return;
    }
    await handleStop();
    await refreshProject();
    if (res?.ok && res.data) {
      await openFile(res.data);
    }
    setRecorderModalMode(null);
  };

  const handleSaveSpied = async (el: SpiedElement) => {
    if (!project) return;
    if (repickTarget) {
      if (repickTarget.onPick) {
        repickTarget.onPick(el);
        await handleStop();
        setRecorderModalMode(null);
        return;
      }
      const saveRes = await window.skena?.saveSpiedObject({
        projectDir: project.rootDir,
        mergeExisting: true,
        object: {
          id: repickTarget.objectId,
          name: el.name,
          selectors: el.selectors,
          frame: el.frame,
        },
      });
      if (saveRes?.ok) {
        const savedRelPath = saveRes.data;
        if (savedRelPath && openTabs.some((t) => t.relPath === savedRelPath)) {
          const fresh = await window.skena?.readFile({
            projectDir: project.rootDir,
            relPath: savedRelPath,
          });
          if (fresh?.ok && fresh.data) {
            updateTabContent(savedRelPath, fresh.data);
          }
        }
        await refreshProject();
        await handleStop();
        setRecorderModalMode(null);
      } else if (saveRes) {
        setError(saveRes.error);
      }
      return;
    }
    const res = await window.skena?.saveSpiedObject({
      projectDir: project.rootDir,
      object: {
        id: el.suggestedId,
        name: el.name,
        selectors: el.selectors,
        frame: el.frame,
      },
    });
    if (res?.ok) {
      setInfo(`Saved object "${el.suggestedId}" to ${res.data}`);
      await refreshProject();
    } else if (res) {
      setError(res.error);
    }
  };

  const handleClose = async () => {
    if (active) await handleStop();
    setRecorderModalMode(null);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ width: 780 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <h2 style={{ margin: 0 }}>
            {repickTarget
              ? `Re-pick Element: ${repickTarget.objectId}`
              : mode === 'record'
                ? 'Web Recorder'
                : 'Web Spy (Element Inspector)'}
          </h2>
          <div style={{ display: 'flex', gap: 6 }}>
            {!repickTarget && (
              <>
                <button
                  className={`btn ${mode === 'record' ? 'btn-primary' : ''}`}
                  onClick={() => void handleSwitchMode('record')}
                >
                  <CircleDot size={14} /> Record
                </button>
                <button
                  className={`btn ${mode === 'spy' ? 'btn-primary' : ''}`}
                  onClick={() => void handleSwitchMode('spy')}
                >
                  <Crosshair size={14} /> Spy
                </button>
              </>
            )}
            <button className="btn" onClick={() => void handleClose()}>
              Tutup
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
            style={{ flex: 1 }}
            disabled={active}
          />
          {!active ? (
            <button className="btn btn-primary" onClick={() => void handleStart()}>
              <Play size={14} /> Mulai Browser
            </button>
          ) : (
            <>
              {mode === 'record' && (
                <button className="btn" onClick={() => void handlePauseToggle()}>
                  {paused ? <Play size={14} /> : <Pause size={14} />}
                  {paused ? 'Lanjutkan' : 'Jeda'}
                </button>
              )}
              <button className="btn btn-danger" onClick={() => void handleStop()}>
                <Square size={14} /> Stop
              </button>
            </>
          )}
        </div>

        {error && <div style={{ color: 'var(--danger)', marginBottom: 8 }}>{error}</div>}
        {info && <div style={{ color: 'var(--success)', marginBottom: 8 }}>{info}</div>}

        {mode === 'record' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              <table className="grid">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>#</th>
                    <th style={{ width: 130 }}>Keyword</th>
                    <th>Target / Args</th>
                    <th>Description (editable)</th>
                    <th style={{ width: 88 }}>Edit</th>
                  </tr>
                </thead>
                <tbody>
                  {steps.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ color: 'var(--text-secondary)' }}>
                        Klik &quot;Mulai Browser&quot; lalu lakukan klik/ketik di halaman untuk
                        merekam langkah.
                      </td>
                    </tr>
                  )}
                  {steps.map((s, idx) => (
                    <tr key={`${s.id}-${idx}`}>
                      <td>{idx + 1}</td>
                      <td>
                        <code>{s.keyword}</code>
                      </td>
                      <td>
                        <code style={{ fontSize: 11 }}>{JSON.stringify(s.args)}</code>
                      </td>
                      <td>
                        <input
                          style={{ width: '100%' }}
                          value={s.description}
                          onChange={(e) => updateStepDesc(idx, e.target.value)}
                        />
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 2 }}>
                          <button
                            className="btn-icon"
                            aria-label="Naikkan step"
                            title="Naikkan step"
                            onClick={() => moveStep(idx, -1)}
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            className="btn-icon"
                            aria-label="Turunkan step"
                            title="Turunkan step"
                            onClick={() => moveStep(idx, 1)}
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            className="btn-icon"
                            aria-label="Hapus step"
                            title="Hapus step"
                            onClick={() => removeStep(idx)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                borderTop: '1px solid var(--border)',
                paddingTop: 10,
              }}
            >
              <input
                value={caseName}
                onChange={(e) => setCaseName(e.target.value)}
                placeholder="Nama Test Case"
                style={{ flex: 1 }}
              />
              <button
                className="btn btn-primary"
                disabled={steps.length === 0 || !project}
                onClick={() => void handleSaveRecording()}
              >
                <Save size={14} /> Simpan ke Proyek ({steps.length} step)
              </button>
            </div>
          </div>
        ) : (
          <div
            style={{
              maxHeight: 340,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {spied.length === 0 && (
              <div style={{ color: 'var(--text-secondary)' }}>
                Mulai Browser dalam mode Spy, sorot elemen di halaman lalu klik untuk menangkap
                selector-nya.
              </div>
            )}
            {spied.map((el, idx) => (
              <div
                key={`${el.suggestedId}-${idx}`}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 6,
                  padding: 10,
                  background: 'var(--bg-elevated)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 6,
                  }}
                >
                  <strong>
                    &lt;{el.tag}&gt; (<code>{el.suggestedId}</code>)
                    {el.frame ? ` (frame: ${el.frame})` : ''}
                  </strong>
                  <button className="btn btn-primary" onClick={() => void handleSaveSpied(el)}>
                    <Save size={13} />{' '}
                    {repickTarget ? `Update "${repickTarget.objectId}"` : 'Simpan ke Object Repo'}
                  </button>
                </div>
                <table className="grid">
                  <thead>
                    <tr>
                      <th style={{ width: 90 }}>Type</th>
                      <th>Selector</th>
                      <th style={{ width: 70 }}>Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {el.selectors.map((sel, i) => (
                      <tr key={i}>
                        <td>{sel.type}</td>
                        <td>
                          <code>{sel.value}</code>
                        </td>
                        <td>{sel.score.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import { Monitor, Play, Save, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DesktopUiNodeInfo } from '../../shared/ipc.js';
import { slugify } from '../../shared/slug.js';
import { useIdeStore } from '../store/useIdeStore.js';

export function DesktopModal() {
  const { project, setShowDesktopModal, refreshProject } = useIdeStore();
  const [appPath, setAppPath] = useState('notepad.exe');
  const [windowTitle, setWindowTitle] = useState('Notepad');
  const [shouldRecord, setShouldRecord] = useState(true);
  const [isActive, setIsActive] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [nodes, setNodes] = useState<DesktopUiNodeInfo[]>([]);
  const [recorded, setRecorded] = useState<DesktopUiNodeInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const api = window.skena;
    if (!api) return;
    return api.onDesktopRecordEvent((node) => {
      setRecorded((prev) => [node, ...prev]);
    });
  }, []);

  const handleLaunchInspect = async () => {
    setIsBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await window.skena?.inspectDesktopApp({
        appPath: appPath.trim() || undefined,
        windowTitleContains: windowTitle.trim() || undefined,
        record: shouldRecord,
      });
      if (!res) return;
      if (!res.ok) setError(res.error);
      else {
        setIsActive(true);
        setNodes(res.nodes);
        setInfo(`Terhubung ke "${res.window.name}" (${res.nodes.length} elemen UIA).`);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleStop = async () => {
    await window.skena?.stopDesktopSession();
    setIsActive(false);
  };

  const handleSaveNode = async (node: DesktopUiNodeInfo) => {
    if (!project) return;
    const objId = `win${slugify(node.automationId || node.name || node.controlType, 'control')}`;
    const selectors = [];
    if (node.automationId) {
      selectors.push({ type: 'id' as const, value: node.automationId, score: 0.98 });
    }
    if (node.name) {
      selectors.push({ type: 'text' as const, value: node.name, score: 0.85 });
    }
    if (selectors.length === 0) {
      selectors.push({ type: 'css' as const, value: node.controlType, score: 0.5 });
    }

    const res = await window.skena?.saveSpiedObject({
      projectDir: project.rootDir,
      object: {
        id: objId,
        name: node.name || node.automationId || node.controlType,
        selectors,
        frame: null,
      },
    });
    if (res?.ok) {
      setInfo(`Objek desktop "${objId}" disimpan ke ${res.data}`);
      await refreshProject();
    } else if (res) {
      setError(res.error);
    }
  };

  const handleClose = async () => {
    if (isActive) await handleStop();
    setShowDesktopModal(false);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ width: 840 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Monitor size={16} /> Windows Desktop Inspector & Recorder (UIA)
          </h2>
          <button className="btn" onClick={() => void handleClose()}>
            Tutup
          </button>
        </div>

        <div
          style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, marginBottom: 10 }}
        >
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Executable / App Path (kosongkan untuk attach)</label>
            <input
              value={appPath}
              onChange={(e) => setAppPath(e.target.value)}
              placeholder="notepad.exe / calc.exe"
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Judul Jendela (Contains)</label>
            <input
              value={windowTitle}
              onChange={(e) => setWindowTitle(e.target.value)}
              placeholder="Notepad / Calculator"
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
            <button
              className="btn btn-primary"
              disabled={isBusy}
              onClick={() => void handleLaunchInspect()}
            >
              <Play size={14} /> {isBusy ? 'Membuka…' : 'Launch & Inspect'}
            </button>
            {isActive && (
              <button className="btn btn-danger" onClick={() => void handleStop()}>
                <Square size={14} /> Stop
              </button>
            )}
          </div>
        </div>

        <label
          style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, fontSize: 12 }}
        >
          <input
            type="checkbox"
            checked={shouldRecord}
            onChange={(e) => setShouldRecord(e.target.checked)}
          />
          Aktifkan rekam fokus elemen live (klik kontrol di aplikasi Windows untuk menangkapnya)
        </label>

        {error && <div style={{ color: 'var(--danger)', marginBottom: 8 }}>{error}</div>}
        {info && <div style={{ color: 'var(--success)', marginBottom: 8 }}>{info}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <strong>UIA Element Tree ({nodes.length})</strong>
            <div style={{ maxHeight: 300, overflowY: 'auto', marginTop: 6 }}>
              <table className="grid">
                <thead>
                  <tr>
                    <th>Control</th>
                    <th>AutomationId / Name</th>
                    <th style={{ width: 68 }}>Simpan</th>
                  </tr>
                </thead>
                <tbody>
                  {nodes.map((n, i) => (
                    <tr key={i}>
                      <td>
                        <code>{n.controlType}</code>
                      </td>
                      <td>
                        {n.automationId && <code>{n.automationId}</code>}
                        {n.name && <div style={{ fontSize: 11 }}>{n.name}</div>}
                      </td>
                      <td>
                        <button className="btn" onClick={() => void handleSaveNode(n)}>
                          <Save size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <strong>Recorded Focus Events ({recorded.length})</strong>
            <div style={{ maxHeight: 300, overflowY: 'auto', marginTop: 6 }}>
              <table className="grid">
                <thead>
                  <tr>
                    <th>Control</th>
                    <th>AutomationId / Name</th>
                    <th style={{ width: 68 }}>Simpan</th>
                  </tr>
                </thead>
                <tbody>
                  {recorded.length === 0 && (
                    <tr>
                      <td colSpan={3} style={{ color: 'var(--text-secondary)' }}>
                        Klik kontrol di jendela Windows target saat sesi aktif.
                      </td>
                    </tr>
                  )}
                  {recorded.map((n, i) => (
                    <tr key={i}>
                      <td>
                        <code>{n.controlType}</code>
                      </td>
                      <td>
                        <code>{n.automationId || n.name}</code>
                      </td>
                      <td>
                        <button className="btn" onClick={() => void handleSaveNode(n)}>
                          <Save size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

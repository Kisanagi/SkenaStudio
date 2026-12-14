import { Monitor, Play, Save, Square, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DesktopUiNodeInfo, RecordedStep } from '../../shared/ipc.js';
import { slugify } from '../../shared/slug.js';
import { useIdeStore } from '../store/useIdeStore.js';

interface RecordedDesktopItem {
  id: string;
  node: DesktopUiNodeInfo;
  keyword: 'desktopClick' | 'desktopSetText' | 'desktopVerifyText';
  value: string;
}

function buildDesktopObjectCandidate(node: DesktopUiNodeInfo) {
  const objId = `win${slugify(node.automationId || node.name || node.controlType, 'control')}`;
  const selectors: Array<{ type: 'id' | 'text' | 'css'; value: string; score: number }> = [];
  if (node.automationId) {
    selectors.push({ type: 'id', value: node.automationId, score: 0.98 });
  }
  if (node.name) {
    selectors.push({ type: 'text', value: node.name, score: 0.85 });
  }
  if (selectors.length === 0) {
    selectors.push({ type: 'css', value: node.controlType, score: 0.5 });
  }
  return {
    suggestedId: objId,
    name: node.name || node.automationId || node.controlType,
    selectors,
    frame: null,
  };
}

export function DesktopModal() {
  const { project, setShowDesktopModal, refreshProject, openFile } = useIdeStore();
  const [appPath, setAppPath] = useState('notepad.exe');
  const [windowTitle, setWindowTitle] = useState('Notepad');
  const [shouldRecord, setShouldRecord] = useState(true);
  const [isActive, setIsActive] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [nodes, setNodes] = useState<DesktopUiNodeInfo[]>([]);
  const [recordedSteps, setRecordedSteps] = useState<RecordedDesktopItem[]>([]);
  const [caseName, setCaseName] = useState('Desktop Recorded Case');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const api = window.skena;
    if (!api) return;
    return api.onDesktopRecordEvent((node) => {
      const isEdit = /edit|text/i.test(node.controlType);
      setRecordedSteps((prev) => [
        ...prev,
        {
          id: `d-${Date.now()}-${prev.length + 1}`,
          node,
          keyword: isEdit ? 'desktopSetText' : 'desktopClick',
          value: isEdit ? 'Hello Skena' : '',
        },
      ]);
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
        setInfo(`Terhubung ke "${res.window.name}" (${res.nodes.length} elemen desktop).`);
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
    const cand = buildDesktopObjectCandidate(node);
    const res = await window.skena?.saveSpiedObject({
      projectDir: project.rootDir,
      object: {
        id: cand.suggestedId,
        name: cand.name,
        selectors: cand.selectors,
        frame: null,
      },
    });
    if (res?.ok) {
      setInfo(`Objek desktop "${cand.suggestedId}" disimpan ke ${res.data}`);
      await refreshProject();
    } else if (res) {
      setError(res.error);
    }
  };

  const addNodeToRecording = (
    node: DesktopUiNodeInfo,
    keyword: 'desktopClick' | 'desktopSetText' | 'desktopVerifyText',
  ) => {
    setRecordedSteps((prev) => [
      ...prev,
      {
        id: `d-${Date.now()}-${prev.length + 1}`,
        node,
        keyword,
        value: keyword === 'desktopClick' ? '' : node.name || 'Expected',
      },
    ]);
  };

  const handleSaveToTestCase = async () => {
    if (!project || recordedSteps.length === 0) return;
    const launchStep: RecordedStep = appPath.trim()
      ? {
          id: 'step-launch',
          keyword: 'launchDesktopApp',
          args: {
            appPath: appPath.trim(),
            ...(windowTitle.trim() ? { windowTitleContains: windowTitle.trim() } : {}),
          },
          description: `Launch ${appPath.trim()}`,
        }
      : {
          id: 'step-attach',
          keyword: 'attachDesktopApp',
          args: { windowTitleContains: windowTitle.trim() },
          description: `Attach to ${windowTitle.trim()}`,
        };

    const actionSteps: RecordedStep[] = recordedSteps.map((item, idx) => {
      const cand = buildDesktopObjectCandidate(item.node);
      const args: Record<string, unknown> = {};
      if (item.keyword === 'desktopSetText') args.text = item.value;
      if (item.keyword === 'desktopVerifyText') args.expected = item.value;
      return {
        id: `step-${idx + 2}`,
        keyword: item.keyword,
        args,
        description: `${item.keyword} ${cand.name}`,
        objectCandidate: cand,
      };
    });

    const closeStep: RecordedStep = {
      id: `step-${actionSteps.length + 2}`,
      keyword: 'closeWindowsApp',
      args: {},
      description: 'Close desktop app',
    };

    const res = await window.skena?.saveRecording({
      projectDir: project.rootDir,
      caseName: caseName.trim() || 'Desktop Recorded Case',
      steps: [launchStep, ...actionSteps, closeStep],
    });

    if (res?.ok && res.data) {
      await handleStop();
      await refreshProject();
      await openFile(res.data);
      setShowDesktopModal(false);
    } else if (res && !res.ok) {
      setError(res.error);
    }
  };

  const handleClose = async () => {
    if (isActive) await handleStop();
    setShowDesktopModal(false);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ width: 920, maxHeight: '90vh', overflowY: 'auto' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Monitor size={16} /> Desktop Inspector & Action Recorder (Windows UIA / macOS / Linux)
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
              placeholder="notepad.exe / calc.exe / TextEdit"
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
          Aktifkan rekam fokus elemen live (klik kontrol di aplikasi target untuk otomatis masuk ke
          daftar step)
        </label>

        {error && <div style={{ color: 'var(--danger)', marginBottom: 8 }}>{error}</div>}
        {info && <div style={{ color: 'var(--success)', marginBottom: 8 }}>{info}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <strong>Desktop Element Tree ({nodes.length})</strong>
            <div style={{ maxHeight: 290, overflowY: 'auto', marginTop: 6 }}>
              <table className="grid">
                <thead>
                  <tr>
                    <th>Control</th>
                    <th>AutomationId / Name</th>
                    <th style={{ width: 135 }}>Aksi</th>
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
                        <div style={{ display: 'flex', gap: 3 }}>
                          <button
                            className="btn"
                            title="Tambahkan Click ke Rekaman"
                            onClick={() => addNodeToRecording(n, 'desktopClick')}
                          >
                            +Click
                          </button>
                          <button
                            className="btn"
                            title="Tambahkan Verify Text"
                            onClick={() => addNodeToRecording(n, 'desktopVerifyText')}
                          >
                            +Ver
                          </button>
                          <button
                            className="btn-icon"
                            title="Simpan Object"
                            onClick={() => void handleSaveNode(n)}
                          >
                            <Save size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <strong>Recorded Steps ({recordedSteps.length})</strong>
              <div style={{ display: 'flex', gap: 4 }}>
                <input
                  value={caseName}
                  onChange={(e) => setCaseName(e.target.value)}
                  placeholder="Nama Test Case..."
                  style={{ width: 145 }}
                />
                <button
                  className="btn btn-primary"
                  disabled={recordedSteps.length === 0}
                  onClick={() => void handleSaveToTestCase()}
                >
                  <Save size={12} /> Simpan Case
                </button>
              </div>
            </div>
            <div style={{ maxHeight: 290, overflowY: 'auto', marginTop: 6 }}>
              <table className="grid">
                <thead>
                  <tr>
                    <th>Keyword</th>
                    <th>Target / Value</th>
                    <th style={{ width: 38 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {recordedSteps.length === 0 && (
                    <tr>
                      <td colSpan={3} style={{ color: 'var(--text-secondary)' }}>
                        Klik kontrol di aplikasi target atau klik +Click / +Ver dari Element Tree.
                      </td>
                    </tr>
                  )}
                  {recordedSteps.map((item, i) => (
                    <tr key={item.id}>
                      <td>
                        <select
                          value={item.keyword}
                          onChange={(e) =>
                            setRecordedSteps((prev) =>
                              prev.map((row, idx) =>
                                idx === i
                                  ? {
                                      ...row,
                                      keyword: e.target.value as RecordedDesktopItem['keyword'],
                                    }
                                  : row,
                              ),
                            )
                          }
                        >
                          <option value="desktopClick">desktopClick</option>
                          <option value="desktopSetText">desktopSetText</option>
                          <option value="desktopVerifyText">desktopVerifyText</option>
                        </select>
                      </td>
                      <td>
                        <div style={{ fontSize: 11 }}>
                          <code>
                            {item.node.automationId || item.node.name || item.node.controlType}
                          </code>
                        </div>
                        {item.keyword !== 'desktopClick' && (
                          <input
                            style={{ width: '100%', marginTop: 3 }}
                            placeholder={
                              item.keyword === 'desktopSetText'
                                ? 'Text input...'
                                : 'Expected text...'
                            }
                            value={item.value}
                            onChange={(e) =>
                              setRecordedSteps((prev) =>
                                prev.map((row, idx) =>
                                  idx === i ? { ...row, value: e.target.value } : row,
                                ),
                              )
                            }
                          />
                        )}
                      </td>
                      <td>
                        <button
                          className="btn-icon"
                          onClick={() =>
                            setRecordedSteps((prev) => prev.filter((_, idx) => idx !== i))
                          }
                        >
                          <Trash2 size={12} />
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

import { Plus, RefreshCw, Save, Smartphone, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { MobileEnvStatus, MobileUiElementInfo, RecordedStep } from '../../shared/ipc.js';
import { useIdeStore } from '../store/useIdeStore.js';

export function MobileModal() {
  const { project, setShowMobileModal, refreshProject, openFile } = useIdeStore();
  const [serverUrl, setServerUrl] = useState('http://127.0.0.1:4723');
  const [platformName, setPlatformName] = useState<'Android' | 'iOS'>('Android');
  const [deviceName, setDeviceName] = useState('emulator-5554');
  const [appPath, setAppPath] = useState('');
  const [bundleId, setBundleId] = useState('');
  const [udid, setUdid] = useState('');
  const [platformVersion, setPlatformVersion] = useState('');
  const [envStatus, setEnvStatus] = useState<MobileEnvStatus | null>(null);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [elements, setElements] = useState<MobileUiElementInfo[]>([]);
  const [recordedSteps, setRecordedSteps] = useState<RecordedStep[]>([]);
  const [caseName, setCaseName] = useState('Mobile Recorded Case');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const checkEnv = useCallback(async () => {
    setError(null);
    const res = await window.skena?.getMobileEnvStatus(serverUrl);
    if (res) {
      setEnvStatus(res);
      if (res.devices[0]) {
        setDeviceName(res.devices[0].model || res.devices[0].id);
        if (res.devices[0].platform === 'iOS') {
          setPlatformName('iOS');
          setUdid(res.devices[0].id);
        }
      }
    }
  }, [serverUrl]);

  useEffect(() => {
    void checkEnv();
  }, [checkEnv]);

  const handleInspect = async () => {
    setIsLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await window.skena?.inspectMobileApp({
        serverUrl,
        platformName,
        deviceName,
        app: appPath.trim() || undefined,
        bundleId: bundleId.trim() || undefined,
        udid: udid.trim() || undefined,
        platformVersion: platformVersion.trim() || undefined,
      });
      if (!res) return;
      if (!res.ok) setError(res.error);
      else {
        setScreenshot(res.screenshotBase64 || null);
        setElements(res.elements);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveElement = async (el: MobileUiElementInfo) => {
    if (!project || el.selectors.length === 0) return;
    const res = await window.skena?.saveSpiedObject({
      projectDir: project.rootDir,
      object: {
        id: el.id,
        name: el.contentDesc || el.text || el.id,
        selectors: el.selectors,
        frame: null,
      },
    });
    if (res?.ok) {
      setInfo(`Saved mobile object "${el.id}" to ${res.data}`);
      await refreshProject();
    } else if (res) {
      setError(res.error);
    }
  };

  const addRecordedAction = (
    el: MobileUiElementInfo,
    keyword: 'tap' | 'mobileSetText' | 'mobileVerifyText',
  ) => {
    const args: Record<string, unknown> = {};
    if (keyword === 'mobileSetText') args.text = el.text || 'sample text';
    if (keyword === 'mobileVerifyText') args.expected = el.text || el.contentDesc || 'Expected';
    const nextStep: RecordedStep = {
      id: `step-${recordedSteps.length + 1}`,
      keyword,
      args,
      description: `${keyword} on ${el.contentDesc || el.text || el.id}`,
      objectCandidate:
        el.selectors.length > 0
          ? {
              suggestedId: el.id,
              name: el.contentDesc || el.text || el.id,
              selectors: el.selectors,
              frame: null,
            }
          : undefined,
    };
    setRecordedSteps((prev) => [...prev, nextStep]);
  };

  const addGestureStep = (keyword: 'swipe' | 'pressBack') => {
    const step: RecordedStep =
      keyword === 'swipe'
        ? {
            id: `step-${recordedSteps.length + 1}`,
            keyword: 'swipe',
            args: { startX: 500, startY: 1200, endX: 500, endY: 400, durationMs: 350 },
            description: 'Swipe up',
          }
        : {
            id: `step-${recordedSteps.length + 1}`,
            keyword: 'pressBack',
            args: {},
            description: 'Press Back',
          };
    setRecordedSteps((prev) => [...prev, step]);
  };

  const updateStepArg = (idx: number, key: string, value: string) => {
    setRecordedSteps((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, args: { ...s.args, [key]: value } } : s)),
    );
  };

  const handleSaveRecording = async () => {
    if (!project || recordedSteps.length === 0) return;
    const startArgs: Record<string, unknown> = {
      serverUrl,
      platformName,
      deviceName,
    };
    if (appPath.trim()) startArgs.app = appPath.trim();
    if (bundleId.trim()) startArgs.bundleId = bundleId.trim();
    if (udid.trim()) startArgs.udid = udid.trim();
    if (platformVersion.trim()) startArgs.platformVersion = platformVersion.trim();

    const fullSteps: RecordedStep[] = [
      {
        id: 'step-start',
        keyword: 'startApplication',
        args: startArgs,
        description: `Start ${platformName} app on ${deviceName}`,
      },
      ...recordedSteps,
      {
        id: 'step-close',
        keyword: 'closeApplication',
        args: {},
        description: 'Close mobile session',
      },
    ];

    const res = await window.skena?.saveRecording({
      projectDir: project.rootDir,
      caseName: caseName.trim() || 'Mobile Recorded Case',
      steps: fullSteps,
    });
    if (res?.ok && res.data) {
      setInfo(`Test Case Mobile disimpan ke ${res.data}`);
      await refreshProject();
      await openFile(res.data);
      setShowMobileModal(false);
    } else if (res && !res.ok) {
      setError(res.error);
    }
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
            <Smartphone size={16} /> Mobile Device Manager, Spy & Action Recorder (Android / iOS)
          </h2>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn" onClick={() => void checkEnv()}>
              <RefreshCw size={13} /> Cek Device & Appium
            </button>
            <button className="btn" onClick={() => setShowMobileModal(false)}>
              Tutup
            </button>
          </div>
        </div>

        {envStatus && (
          <div
            style={{
              display: 'flex',
              gap: 10,
              marginBottom: 12,
              padding: 8,
              borderRadius: 6,
              background: 'var(--bg-elevated)',
              fontSize: 12,
              flexWrap: 'wrap',
            }}
          >
            <span className={`badge ${envStatus.adbAvailable ? 'passed' : 'failed'}`}>
              ADB: {envStatus.adbAvailable ? 'Tersedia' : 'Belum terpasang'}
            </span>
            <span className={`badge ${envStatus.appiumReady ? 'passed' : 'failed'}`}>
              Appium: {envStatus.appiumReady ? 'Aktif' : 'Offline'}
            </span>
            <span style={{ color: 'var(--text-secondary)' }}>
              Devices: {envStatus.devices.length} (Android + iOS Simulators)
            </span>
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 110px 1fr',
            gap: 8,
            marginBottom: 8,
          }}
        >
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Appium Server URL</label>
            <input value={serverUrl} onChange={(e) => setServerUrl(e.target.value)} />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Platform</label>
            <select
              value={platformName}
              onChange={(e) => setPlatformName(e.target.value as 'Android' | 'iOS')}
            >
              <option value="Android">Android</option>
              <option value="iOS">iOS (XCUITest)</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Device / Emulator / Simulator</label>
            <input value={deviceName} onChange={(e) => setDeviceName(e.target.value)} />
          </div>
        </div>

        {platformName === 'iOS' && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 140px',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <div className="field" style={{ marginBottom: 0 }}>
              <label>iOS Bundle ID</label>
              <input
                placeholder="com.example.MyApp"
                value={bundleId}
                onChange={(e) => setBundleId(e.target.value)}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>UDID (opsional)</label>
              <input
                placeholder="Simulator / Device UDID"
                value={udid}
                onChange={(e) => setUdid(e.target.value)}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>iOS Version</label>
              <input
                placeholder="17.5"
                value={platformVersion}
                onChange={(e) => setPlatformVersion(e.target.value)}
              />
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input
            style={{ flex: 1 }}
            placeholder="Path file .apk / .ipa / .app (opsional jika app sudah terbuka)"
            value={appPath}
            onChange={(e) => setAppPath(e.target.value)}
          />
          <button
            className="btn btn-primary"
            disabled={isLoading}
            onClick={() => void handleInspect()}
          >
            {isLoading ? 'Mengambil UI Tree…' : 'Inspect / Spy Layar'}
          </button>
        </div>

        {error && <div style={{ color: 'var(--danger)', marginBottom: 8 }}>{error}</div>}
        {info && <div style={{ color: 'var(--success)', marginBottom: 8 }}>{info}</div>}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: screenshot ? '200px 1fr' : '1fr',
            gap: 12,
            marginBottom: 14,
          }}
        >
          {screenshot && (
            <img
              alt="Mobile Screen"
              src={`data:image/png;base64,${screenshot}`}
              style={{
                width: '100%',
                border: '1px solid var(--border)',
                borderRadius: 6,
                objectFit: 'contain',
              }}
            />
          )}
          <div style={{ maxHeight: 240, overflowY: 'auto' }}>
            <table className="grid">
              <thead>
                <tr>
                  <th>ID / Tag</th>
                  <th>Selector Terbaik</th>
                  <th style={{ width: 220 }}>Rekam Aksi / Simpan</th>
                </tr>
              </thead>
              <tbody>
                {elements.length === 0 && (
                  <tr>
                    <td colSpan={3} style={{ color: 'var(--text-secondary)' }}>
                      Jalankan Appium server + emulator Android/iOS lalu klik &quot;Inspect / Spy
                      Layar&quot;.
                    </td>
                  </tr>
                )}
                {elements.map((el) => (
                  <tr key={`${el.id}-${el.xpath}`}>
                    <td>
                      <code>{el.id}</code>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{el.tag}</div>
                    </td>
                    <td>
                      <code>
                        {el.selectors[0]?.type}: {el.selectors[0]?.value}
                      </code>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        <button className="btn" onClick={() => addRecordedAction(el, 'tap')}>
                          + Tap
                        </button>
                        <button
                          className="btn"
                          onClick={() => addRecordedAction(el, 'mobileSetText')}
                        >
                          + Text
                        </button>
                        <button
                          className="btn"
                          onClick={() => addRecordedAction(el, 'mobileVerifyText')}
                        >
                          + Verify
                        </button>
                        <button
                          className="btn-icon"
                          title="Simpan ke Object Repository"
                          onClick={() => void handleSaveElement(el)}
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

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
              flexWrap: 'wrap',
              gap: 6,
            }}
          >
            <strong>Recorded Mobile Steps ({recordedSteps.length})</strong>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button className="btn" onClick={() => addGestureStep('swipe')}>
                <Plus size={12} /> Swipe
              </button>
              <button className="btn" onClick={() => addGestureStep('pressBack')}>
                <Plus size={12} /> Back
              </button>
              <input
                value={caseName}
                onChange={(e) => setCaseName(e.target.value)}
                placeholder="Nama Test Case..."
                style={{ width: 170 }}
              />
              <button
                className="btn btn-primary"
                disabled={recordedSteps.length === 0}
                onClick={() => void handleSaveRecording()}
              >
                <Save size={13} /> Simpan ke Test Case
              </button>
            </div>
          </div>

          {recordedSteps.length > 0 && (
            <div style={{ maxHeight: 160, overflowY: 'auto' }}>
              <table className="grid">
                <thead>
                  <tr>
                    <th style={{ width: 34 }}>#</th>
                    <th style={{ width: 130 }}>Keyword</th>
                    <th>Target / Argumen</th>
                    <th style={{ width: 42 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {recordedSteps.map((st, idx) => (
                    <tr key={`${st.id}-${idx}`}>
                      <td>{idx + 1}</td>
                      <td>
                        <code>{st.keyword}</code>
                      </td>
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'wrap',
                          }}
                        >
                          {st.objectCandidate && <code>{st.objectCandidate.suggestedId}</code>}
                          {st.keyword === 'mobileSetText' && (
                            <input
                              placeholder="text"
                              value={String(st.args.text ?? '')}
                              onChange={(e) => updateStepArg(idx, 'text', e.target.value)}
                              style={{ width: 160 }}
                            />
                          )}
                          {st.keyword === 'mobileVerifyText' && (
                            <input
                              placeholder="expected"
                              value={String(st.args.expected ?? '')}
                              onChange={(e) => updateStepArg(idx, 'expected', e.target.value)}
                              style={{ width: 160 }}
                            />
                          )}
                        </div>
                      </td>
                      <td>
                        <button
                          className="btn-icon"
                          onClick={() =>
                            setRecordedSteps((prev) => prev.filter((_, i) => i !== idx))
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
          )}
        </div>
      </div>
    </div>
  );
}

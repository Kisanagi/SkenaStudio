import { RefreshCw, Save, Smartphone } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { MobileEnvStatus, MobileUiElementInfo } from '../../shared/ipc.js';
import { useIdeStore } from '../store/useIdeStore.js';

export function MobileModal() {
  const { project, setShowMobileModal, refreshProject } = useIdeStore();
  const [serverUrl, setServerUrl] = useState('http://127.0.0.1:4723');
  const [platformName, setPlatformName] = useState<'Android' | 'iOS'>('Android');
  const [deviceName, setDeviceName] = useState('emulator-5554');
  const [appPath, setAppPath] = useState('');
  const [envStatus, setEnvStatus] = useState<MobileEnvStatus | null>(null);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [elements, setElements] = useState<MobileUiElementInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const checkEnv = useCallback(async () => {
    setError(null);
    const res = await window.skena?.getMobileEnvStatus(serverUrl);
    if (res) {
      setEnvStatus(res);
      if (res.devices[0]) setDeviceName(res.devices[0].id);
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
            <Smartphone size={16} /> Mobile Device Manager & Appium Spy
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
            }}
          >
            <span className={`badge ${envStatus.adbAvailable ? 'passed' : 'failed'}`}>
              ADB: {envStatus.adbAvailable ? 'Tersedia' : 'Belum terpasang'}
            </span>
            <span className={`badge ${envStatus.appiumReady ? 'passed' : 'failed'}`}>
              Appium: {envStatus.appiumReady ? 'Aktif' : 'Offline'}
            </span>
            <span style={{ color: 'var(--text-secondary)' }}>
              Devices: {envStatus.devices.length}
            </span>
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 120px 1fr',
            gap: 8,
            marginBottom: 10,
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
              <option value="iOS">iOS</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Device / Emulator</label>
            <input value={deviceName} onChange={(e) => setDeviceName(e.target.value)} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input
            style={{ flex: 1 }}
            placeholder="Path file .apk / .ipa (opsional jika app sudah terbuka)"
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
            gridTemplateColumns: screenshot ? '220px 1fr' : '1fr',
            gap: 12,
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
          <div style={{ maxHeight: 300, overflowY: 'auto' }}>
            <table className="grid">
              <thead>
                <tr>
                  <th>ID / Tag</th>
                  <th>Selector Terbaik</th>
                  <th style={{ width: 90 }}>Aksi</th>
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
                      <button className="btn" onClick={() => void handleSaveElement(el)}>
                        <Save size={12} /> Simpan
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
  );
}

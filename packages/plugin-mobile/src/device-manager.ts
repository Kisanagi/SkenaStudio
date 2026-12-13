import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { AppiumClient } from './appium-client.js';

const execFileAsync = promisify(execFile);

export interface MobileDeviceInfo {
  id: string;
  platform: 'Android' | 'iOS';
  state: string;
  model?: string;
  isEmulator: boolean;
}

export interface MobileEnvironmentStatus {
  adbAvailable: boolean;
  appiumReady: boolean;
  appiumMessage: string;
  devices: MobileDeviceInfo[];
}

export function parseAdbDevicesOutput(stdout: string): MobileDeviceInfo[] {
  const devices: MobileDeviceInfo[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('List of devices') || line.startsWith('*')) continue;
    const parts = line.split(/\s+/);
    const id = parts[0];
    const state = parts[1];
    if (!id || !state) continue;
    const modelToken = parts.find((p) => p.startsWith('model:'));
    devices.push({
      id,
      platform: 'Android',
      state,
      model: modelToken ? modelToken.slice('model:'.length) : undefined,
      isEmulator: id.startsWith('emulator-'),
    });
  }
  return devices;
}

export async function listConnectedAndroidDevices(): Promise<{
  adbAvailable: boolean;
  devices: MobileDeviceInfo[];
}> {
  try {
    const { stdout } = await execFileAsync('adb', ['devices', '-l'], { timeout: 5000 });
    return { adbAvailable: true, devices: parseAdbDevicesOutput(stdout) };
  } catch {
    return { adbAvailable: false, devices: [] };
  }
}

export async function getMobileEnvironmentStatus(
  serverUrl = 'http://127.0.0.1:4723',
): Promise<MobileEnvironmentStatus> {
  const [adb, appium] = await Promise.all([
    listConnectedAndroidDevices(),
    new AppiumClient(serverUrl)
      .checkStatus()
      .then((s) => ({ ready: s.ready, message: s.message ?? 'Appium server ready' }))
      .catch((err: unknown) => ({
        ready: false,
        message: err instanceof Error ? err.message : 'Appium server tidak aktif',
      })),
  ]);

  return {
    adbAvailable: adb.adbAvailable,
    appiumReady: appium.ready,
    appiumMessage: appium.message,
    devices: adb.devices,
  };
}

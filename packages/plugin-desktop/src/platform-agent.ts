import { LinuxAtspiClient } from './linux-bridge.js';
import { MacOsAccessibilityClient, type DesktopAgentBridge } from './macos-bridge.js';
import { DesktopSidecarClient } from './sidecar-client.js';

export type { DesktopAgentBridge };

export function createDesktopAgent(
  platform: NodeJS.Platform = process.platform,
): DesktopAgentBridge {
  if (platform === 'win32') {
    const winClient = new DesktopSidecarClient();
    return {
      platform: 'win32',
      start: (onRecord) => winClient.start(onRecord),
      send: (cmd, payload, timeoutMs) => winClient.send(cmd, payload, timeoutMs),
      stop: () => winClient.stop(),
    };
  }
  if (platform === 'darwin') {
    return new MacOsAccessibilityClient();
  }
  if (platform === 'linux') {
    return new LinuxAtspiClient();
  }
  throw new Error(`Unsupported desktop automation platform: ${platform}`);
}

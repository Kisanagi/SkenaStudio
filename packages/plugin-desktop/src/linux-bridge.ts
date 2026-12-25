import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DesktopAgentBridge } from './macos-bridge.js';
import { JsonStdioProcessClient } from './stdio-client.js';

export function resolveLinuxAtspiScriptPath(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    ...(resourcesPath ? [resolve(resourcesPath, 'sidecar/skena_linux_atspi_agent.py')] : []),
    resolve(currentDir, '../sidecar/skena_linux_atspi_agent.py'),
    resolve(process.cwd(), 'packages/plugin-desktop/sidecar/skena_linux_atspi_agent.py'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`skena_linux_atspi_agent.py not found. Checked: ${candidates.join(', ')}`);
}

export class LinuxAtspiClient extends JsonStdioProcessClient implements DesktopAgentBridge {
  readonly platform = 'linux';

  constructor() {
    super({
      label: 'Linux AT-SPI2 sidecar',
      requiredPlatform: 'linux',
      platformErrorMessage: 'Linux AT-SPI2 desktop automation requires Linux.',
      resolveLaunch: () => ({ command: 'python3', args: [resolveLinuxAtspiScriptPath()] }),
    });
  }
}

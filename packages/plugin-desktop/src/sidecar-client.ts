import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JsonStdioProcessClient, type DesktopUiNode } from './stdio-client.js';

export type { DesktopUiNode };

export function resolveDesktopAgentPath(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    ...(resourcesPath ? [resolve(resourcesPath, 'sidecar/SkenaDesktopAgent.exe')] : []),
    resolve(currentDir, '../sidecar/bin/SkenaDesktopAgent.exe'),
    resolve(process.cwd(), 'packages/plugin-desktop/sidecar/bin/SkenaDesktopAgent.exe'),
    resolve(process.cwd(), '../plugin-desktop/sidecar/bin/SkenaDesktopAgent.exe'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    `SkenaDesktopAgent.exe not found. Run "pnpm --filter @skena/plugin-desktop build:sidecar" on Windows. Checked: ${candidates.join(', ')}`,
  );
}

export class DesktopSidecarClient extends JsonStdioProcessClient {
  constructor() {
    super({
      label: 'Desktop sidecar',
      requiredPlatform: 'win32',
      platformErrorMessage: 'Windows UI Automation desktop testing is only supported on Windows.',
      resolveLaunch: () => ({ command: resolveDesktopAgentPath(), args: [] }),
    });
  }
}

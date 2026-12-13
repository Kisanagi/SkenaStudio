import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { app } from 'electron';

export function resolveAppIconPath(): string | undefined {
  const fileName = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  const candidates = app.isPackaged
    ? [
        join(process.resourcesPath, 'icons', fileName),
        join(process.resourcesPath, 'icons', 'icon.png'),
      ]
    : [resolve(__dirname, '../../build', fileName), resolve(__dirname, '../../build/icon.png')];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

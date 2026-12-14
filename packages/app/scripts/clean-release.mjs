import { existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(scriptDir, '..');
const repoRoot = resolve(appDir, '..', '..');
const releaseDir = join(repoRoot, 'release');
const resourcesStageDir = join(appDir, 'resources-stage');

const removableDirs = ['win-unpacked', 'mac', 'mac-arm64', 'linux-unpacked'];
const removableFiles = new Set(['builder-debug.yml', 'builder-effective-config.yaml']);

if (existsSync(releaseDir)) {
  for (const dirName of removableDirs) {
    rmSync(join(releaseDir, dirName), { recursive: true, force: true });
  }

  for (const entry of readdirSync(releaseDir)) {
    if (removableFiles.has(entry) || entry.endsWith('.blockmap')) {
      rmSync(join(releaseDir, entry), { force: true });
    }
  }
}

if (existsSync(resourcesStageDir)) {
  rmSync(resourcesStageDir, { recursive: true, force: true });
}

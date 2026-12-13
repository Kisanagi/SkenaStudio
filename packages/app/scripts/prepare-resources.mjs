import { cp, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(scriptDir, '..');
const repoRoot = resolve(appDir, '../..');
const stageDir = resolve(appDir, 'resources-stage');

const CJS_SHIM_BANNER = `import { createRequire as __skenaCreateRequire } from 'node:module';
import { fileURLToPath as __skenaFileURLToPath } from 'node:url';
import { dirname as __skenaDirname } from 'node:path';
const require = __skenaCreateRequire(import.meta.url);
const __filename = __skenaFileURLToPath(import.meta.url);
const __dirname = __skenaDirname(__filename);`;

await rm(stageDir, { recursive: true, force: true });
await Promise.all([
  mkdir(resolve(stageDir, 'cli'), { recursive: true }),
  mkdir(resolve(stageDir, 'recorder'), { recursive: true }),
  mkdir(resolve(stageDir, 'node_modules'), { recursive: true }),
  mkdir(resolve(stageDir, 'sidecar'), { recursive: true }),
  mkdir(resolve(stageDir, 'icons'), { recursive: true }),
]);

// 1. Bundle standalone CLI (all workspace + npm deps inlined except playwright-core)
await build({
  entryPoints: [resolve(repoRoot, 'packages/cli/src/bin.ts')],
  outfile: resolve(stageDir, 'cli/bin.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  external: ['playwright-core'],
  banner: { js: CJS_SHIM_BANNER },
  logLevel: 'info',
});

// 2. Bundle standalone Recorder worker
await build({
  entryPoints: [resolve(repoRoot, 'packages/recorder/src/bin.ts')],
  outfile: resolve(stageDir, 'recorder/bin.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  external: ['playwright-core'],
  banner: { js: CJS_SHIM_BANNER },
  logLevel: 'info',
});

// 3. Copy self-contained playwright-core (zero npm dependencies) for CLI, Recorder, & Browser Installer
const pwSource = resolve(repoRoot, 'packages/plugin-web/node_modules/playwright-core');
if (!existsSync(pwSource)) {
  throw new Error(`playwright-core not found at ${pwSource}`);
}
await cp(pwSource, resolve(stageDir, 'node_modules/playwright-core'), {
  recursive: true,
  dereference: true,
});

// 4. Copy Windows UIA sidecar if built
const sidecarExe = resolve(repoRoot, 'packages/plugin-desktop/sidecar/bin/SkenaDesktopAgent.exe');
if (existsSync(sidecarExe)) {
  await cp(sidecarExe, resolve(stageDir, 'sidecar/SkenaDesktopAgent.exe'));
}

// 5. Copy application icons for BrowserWindow, Taskbar, and About dialog
for (const iconFile of ['icon.png', 'icon.ico']) {
  const srcIcon = resolve(appDir, 'build', iconFile);
  if (existsSync(srcIcon)) {
    await cp(srcIcon, resolve(stageDir, 'icons', iconFile));
  }
}

console.log('Prepared standalone packaged resources in', stageDir);

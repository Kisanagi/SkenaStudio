import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { BrowserType } from '@skena/schema';

export interface BrowserInstallStatus {
  browsersDir: string;
  chromiumInstalled: boolean;
  firefoxInstalled: boolean;
  webkitInstalled: boolean;
}

export function getPlaywrightBrowsersDir(): string {
  if (process.env['PLAYWRIGHT_BROWSERS_PATH'] && process.env['PLAYWRIGHT_BROWSERS_PATH'] !== '0') {
    return process.env['PLAYWRIGHT_BROWSERS_PATH'];
  }
  if (process.platform === 'win32') {
    return join(
      process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'),
      'ms-playwright',
    );
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Caches', 'ms-playwright');
  }
  return join(homedir(), '.cache', 'ms-playwright');
}

export function getBrowserInstallStatus(): BrowserInstallStatus {
  const browsersDir = getPlaywrightBrowsersDir();
  let entries: string[] = [];
  if (existsSync(browsersDir)) {
    try {
      entries = readdirSync(browsersDir);
    } catch {
      entries = [];
    }
  }

  return {
    browsersDir,
    chromiumInstalled: entries.some((e) => e.startsWith('chromium-')),
    firefoxInstalled: entries.some((e) => e.startsWith('firefox-')),
    webkitInstalled: entries.some((e) => e.startsWith('webkit-')),
  };
}

function resolvePlaywrightCliPath(): string | null {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    ...(resourcesPath ? [resolve(resourcesPath, 'node_modules/playwright-core/cli.js')] : []),
    resolve(process.cwd(), 'node_modules/playwright-core/cli.js'),
    resolve(process.cwd(), 'packages/plugin-web/node_modules/playwright-core/cli.js'),
    resolve(__dirname, '../../../plugin-web/node_modules/playwright-core/cli.js'),
    resolve(__dirname, '../../../../node_modules/playwright-core/cli.js'),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return null;
}

export async function installPlaywrightBrowser(
  browser: BrowserType,
  onProgress?: (line: string) => void,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const cliPath = resolvePlaywrightCliPath();
  const cmd = cliPath ? process.execPath : process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const args = cliPath ? [cliPath, 'install', browser] : ['playwright-core', 'install', browser];
  const env = cliPath ? { ...process.env, ELECTRON_RUN_AS_NODE: '1' } : process.env;

  return new Promise((resolvePromise) => {
    const child = spawn(cmd, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let lastError = '';

    child.stdout?.on('data', (chunk: Buffer) => {
      for (const line of chunk.toString('utf-8').split(/\r?\n/)) {
        if (line.trim()) onProgress?.(line.trim());
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf-8').trim();
      if (text) {
        lastError = text;
        onProgress?.(text);
      }
    });

    child.on('close', (code) => {
      if (code === 0) resolvePromise({ ok: true });
      else resolvePromise({ ok: false, error: lastError || `Browser install exited (${code})` });
    });

    child.on('error', (err) => {
      resolvePromise({ ok: false, error: err.message });
    });
  });
}

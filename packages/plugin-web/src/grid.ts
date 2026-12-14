import type { GridConfig } from '@skena/core';
import type { BrowserType } from '@skena/schema';

export interface ResolvedGridTarget {
  mode: 'playwright' | 'cdp';
  wsEndpoint: string;
}

function mapCloudBrowserName(browser: BrowserType): string {
  switch (browser) {
    case 'chromium':
      return 'chrome';
    case 'firefox':
      return 'playwright-firefox';
    case 'webkit':
      return 'playwright-webkit';
  }
}

export function resolveGridTarget(grid: GridConfig, browserType: BrowserType): ResolvedGridTarget {
  if (grid.provider === 'cdp') {
    if (!grid.wsEndpoint) {
      throw new Error(
        'Grid provider "cdp" requires wsEndpoint (e.g. http://127.0.0.1:9222 or ws://...).',
      );
    }
    return { mode: 'cdp', wsEndpoint: grid.wsEndpoint };
  }

  if (grid.provider === 'playwright-grid') {
    if (!grid.wsEndpoint) {
      throw new Error(
        'Grid provider "playwright-grid" requires wsEndpoint (e.g. ws://127.0.0.1:3000/).',
      );
    }
    return { mode: 'playwright', wsEndpoint: grid.wsEndpoint };
  }

  if (grid.provider === 'browserstack') {
    const username = grid.username ?? process.env.BROWSERSTACK_USERNAME ?? '';
    const accessKey = grid.accessKey ?? process.env.BROWSERSTACK_ACCESS_KEY ?? '';
    if (!username || !accessKey) {
      throw new Error(
        'BrowserStack requires username and accessKey (or BROWSERSTACK_USERNAME/ACCESS_KEY).',
      );
    }
    const caps = {
      browser: mapCloudBrowserName(browserType),
      os: 'osx',
      os_version: 'sonoma',
      name: 'Skena Cloud Run',
      build: 'Skena Automation',
      'browserstack.username': username,
      'browserstack.accessKey': accessKey,
      ...(grid.capabilities ?? {}),
    };
    const base = grid.wsEndpoint ?? 'wss://cdp.browserstack.com/playwright';
    const sep = base.includes('?') ? '&' : '?';
    return {
      mode: 'playwright',
      wsEndpoint: `${base}${sep}caps=${encodeURIComponent(JSON.stringify(caps))}`,
    };
  }

  if (grid.provider === 'lambdatest') {
    const username = grid.username ?? process.env.LT_USERNAME ?? '';
    const accessKey = grid.accessKey ?? process.env.LT_ACCESS_KEY ?? '';
    if (!username || !accessKey) {
      throw new Error('LambdaTest requires username and accessKey (or LT_USERNAME/LT_ACCESS_KEY).');
    }
    const caps = {
      browserName:
        browserType === 'chromium'
          ? 'Chrome'
          : browserType === 'firefox'
            ? 'pw-firefox'
            : 'pw-webkit',
      browserVersion: 'latest',
      'LT:Options': {
        platform: 'Windows 11',
        build: 'Skena Automation',
        name: 'Skena Cloud Run',
        user: username,
        accessKey,
        ...(grid.capabilities ?? {}),
      },
    };
    const base = grid.wsEndpoint ?? 'wss://cdp.lambdatest.com/playwright';
    const sep = base.includes('?') ? '&' : '?';
    return {
      mode: 'playwright',
      wsEndpoint: `${base}${sep}capabilities=${encodeURIComponent(JSON.stringify(caps))}`,
    };
  }

  // saucelabs
  const username = grid.username ?? process.env.SAUCE_USERNAME ?? '';
  const accessKey = grid.accessKey ?? process.env.SAUCE_ACCESS_KEY ?? '';
  if (!grid.wsEndpoint && (!username || !accessKey)) {
    throw new Error('Sauce Labs requires wsEndpoint or username + accessKey.');
  }
  const base =
    grid.wsEndpoint ??
    `wss://${encodeURIComponent(username)}:${encodeURIComponent(accessKey)}@ondemand.us-west-1.saucelabs.com/playwright`;
  return { mode: 'playwright', wsEndpoint: base };
}

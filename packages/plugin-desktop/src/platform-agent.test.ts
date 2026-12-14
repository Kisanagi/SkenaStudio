import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildMacOsJxaScript, createDesktopAgent, resolveLinuxAtspiScriptPath } from './index.js';

describe('Fase 15.4 — Cross-OS Desktop Agent Factory', () => {
  it('routes win32, darwin, and linux platforms to their respective adapters', () => {
    expect(createDesktopAgent('win32').platform).toBe('win32');
    expect(createDesktopAgent('darwin').platform).toBe('darwin');
    expect(createDesktopAgent('linux').platform).toBe('linux');
  });

  it('builds safe JXA Accessibility scripts for macOS without shell interpolation', () => {
    for (const cmd of ['attach', 'inspect', 'click', 'setText', 'getText']) {
      const script = buildMacOsJxaScript(cmd);
      expect(script).toContain('function run(argv)');
      expect(script).toContain("Application('System Events')");
    }
  });

  it('ships the Linux AT-SPI2 Python sidecar script in the package', () => {
    const scriptPath = resolveLinuxAtspiScriptPath();
    expect(existsSync(scriptPath)).toBe(true);
  });
});

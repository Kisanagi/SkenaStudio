import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveProjectReportPath } from './project-service.js';
import {
  isAllowedWindowNavigation,
  isTrustedIpcSenderFrame,
  normalizeTrustPath,
  validateUpdateFeedUrl,
} from './security-utils.js';

describe('@skena/app main-process security guards', () => {
  it('enforces HTTPS on SKENA_UPDATE_URL feed validation', () => {
    expect(validateUpdateFeedUrl(undefined)).toEqual({ ok: true });
    expect(validateUpdateFeedUrl('   ')).toEqual({ ok: true });
    expect(validateUpdateFeedUrl('http://updates.evil.example.com/win').ok).toBe(false);
    expect(validateUpdateFeedUrl('ftp://updates.evil.example.com/win').ok).toBe(false);
    expect(validateUpdateFeedUrl('not-a-valid-url').ok).toBe(false);
    expect(validateUpdateFeedUrl('https://releases.skena.dev/win')).toEqual({
      ok: true,
      url: 'https://releases.skena.dev/win',
    });
  });

  it('normalizes Workspace Trust paths across trailing slashes and platform casing', () => {
    expect(normalizeTrustPath('D:\\Work\\ProjectA\\', 'win32')).toBe(
      normalizeTrustPath('d:/work/projecta', 'win32'),
    );
    expect(normalizeTrustPath('/home/qa/ProjectA/', 'linux')).not.toBe(
      normalizeTrustPath('/home/qa/projecta', 'linux'),
    );
  });

  it('verifies IPC sender frames strictly (top-level frame + exact origin/protocol)', () => {
    expect(isTrustedIpcSenderFrame(null, null)).toBe(false);
    expect(
      isTrustedIpcSenderFrame(
        { parent: { url: 'file:///C:/app/index.html' }, url: 'file:///C:/app/report.html' },
        null,
      ),
    ).toBe(false);
    expect(isTrustedIpcSenderFrame({ parent: null, url: 'https://evil.example.com' }, null)).toBe(
      false,
    );
    expect(
      isTrustedIpcSenderFrame(
        { parent: null, url: 'http://localhost:5173.evil.com/index.html' },
        'http://localhost:5173',
      ),
    ).toBe(false);
    expect(
      isTrustedIpcSenderFrame(
        { parent: null, url: 'http://localhost:5173/index.html' },
        'http://localhost:5173',
      ),
    ).toBe(true);
    expect(
      isTrustedIpcSenderFrame(
        { parent: null, url: 'file:///C:/Program%20Files/Skena/out/renderer/index.html' },
        null,
      ),
    ).toBe(true);
  });

  it('locks BrowserWindow top-level navigation to app entrypoint only', () => {
    const prodHtml = resolve('C:/Program Files/Skena/resources/app.asar/out/renderer/index.html');
    const prodUrl = pathToFileURL(prodHtml).href;

    expect(isAllowedWindowNavigation(prodUrl, null, prodHtml, 'win32')).toBe(true);
    expect(isAllowedWindowNavigation(`${prodUrl}#editor`, null, prodHtml, 'win32')).toBe(true);
    expect(isAllowedWindowNavigation('https://evil.example.com', null, prodHtml, 'win32')).toBe(
      false,
    );
    expect(isAllowedWindowNavigation('javascript:alert(1)', null, prodHtml, 'win32')).toBe(false);
    expect(
      isAllowedWindowNavigation('file:///C:/Windows/System32/calc.exe', null, prodHtml, 'win32'),
    ).toBe(false);
    expect(
      isAllowedWindowNavigation(
        'http://localhost:5173.evil.com/index.html',
        'http://localhost:5173',
        prodHtml,
        'win32',
      ),
    ).toBe(false);
    expect(
      isAllowedWindowNavigation(
        'http://localhost:5173/index.html',
        'http://localhost:5173',
        prodHtml,
        'win32',
      ),
    ).toBe(true);
  });

  it('restricts external report opening strictly to HTML files inside Reports/', () => {
    const projectDir = resolve('C:/Projects/DemoSkena');
    expect(resolveProjectReportPath(projectDir, 'Reports/run-1/report.html')).toBe(
      join(projectDir, 'Reports', 'run-1', 'report.html'),
    );
    expect(() => resolveProjectReportPath(projectDir, 'Reports/run-1/payload.exe')).toThrow();
    expect(() =>
      resolveProjectReportPath(projectDir, 'Reports/../Test Cases/sneaky.html'),
    ).toThrow();
    expect(() => resolveProjectReportPath(projectDir, 'Reports/../../outside.html')).toThrow();
  });
});

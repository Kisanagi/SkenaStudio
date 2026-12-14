import { posix, resolve, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';

export function normalizeTrustPath(
  projectDir: string,
  platform: NodeJS.Platform = process.platform,
): string {
  const pathImpl = platform === 'win32' ? win32 : posix;
  const resolved = pathImpl.resolve(projectDir).replace(/[\\/]+$/, '');
  return platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function validateUpdateFeedUrl(
  rawUrl?: string,
): { ok: true; url?: string } | { ok: false; error: string } {
  if (!rawUrl || !rawUrl.trim()) {
    return { ok: true };
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'SKENA_UPDATE_URL tidak valid.' };
  }
  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Demi keamanan (anti-MITM), SKENA_UPDATE_URL wajib menggunakan protokol HTTPS.',
    };
  }
  return { ok: true, url: parsed.toString() };
}

export function isTrustedIpcSenderFrame(
  frame: { parent: unknown; url?: string | null } | null | undefined,
  allowedDevOrigin: string | null,
): boolean {
  if (!frame || frame.parent !== null) {
    return false;
  }
  const rawUrl = frame.url ?? '';
  if (!rawUrl) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (allowedDevOrigin && parsed.origin === allowedDevOrigin) {
    return true;
  }
  return parsed.protocol === 'file:';
}

export function isAllowedWindowNavigation(
  navigationUrl: string,
  allowedDevOrigin: string | null,
  prodIndexHtmlPath: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(navigationUrl);
  } catch {
    return false;
  }
  if (allowedDevOrigin) {
    return parsed.origin === allowedDevOrigin;
  }
  if (parsed.protocol !== 'file:') {
    return false;
  }
  try {
    const navFilePath = resolve(fileURLToPath(parsed));
    const expectedPath = resolve(prodIndexHtmlPath);
    return platform === 'win32'
      ? navFilePath.toLowerCase() === expectedPath.toLowerCase()
      : navFilePath === expectedPath;
  } catch {
    return false;
  }
}

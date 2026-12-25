import { isAbsolute, relative, resolve } from 'node:path';

export function safeResolve(rootDir: string, relPath: string, label = 'Path'): string {
  const root = resolve(rootDir);
  const full = resolve(root, relPath);
  const rootCmp = process.platform === 'win32' ? root.toLowerCase() : root;
  const fullCmp = process.platform === 'win32' ? full.toLowerCase() : full;
  const rel = relative(rootCmp, fullCmp);
  if (rel && (rel === '..' || rel.startsWith('..\\') || rel.startsWith('../') || isAbsolute(rel))) {
    throw new Error(
      `${label} "${relPath}" escapes project directory (path traversal is not allowed)`,
    );
  }
  return full;
}

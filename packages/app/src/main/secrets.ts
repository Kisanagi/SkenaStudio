import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { app, safeStorage } from 'electron';

function getSecretsPath(): string {
  return join(app.getPath('userData'), 'skena-secrets.json');
}

async function readStore(): Promise<Record<string, string>> {
  try {
    const raw = await readFile(getSecretsPath(), 'utf-8');
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {};
  }
}

async function writeStore(store: Record<string, string>): Promise<void> {
  const filePath = getSecretsPath();
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(store, null, 2)}\n`, 'utf-8');
}

export async function setSecret(name: string, plaintext: string): Promise<void> {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('OS Keychain encryption (safeStorage) is not available on this machine.');
  }
  const encrypted = safeStorage.encryptString(plaintext).toString('base64');
  const store = await readStore();
  store[name] = encrypted;
  await writeStore(store);
}

export async function getSecret(name: string): Promise<string | null> {
  if (!safeStorage.isEncryptionAvailable()) return null;
  const store = await readStore();
  const encoded = store[name];
  if (!encoded) return null;
  try {
    return safeStorage.decryptString(Buffer.from(encoded, 'base64'));
  } catch {
    return null;
  }
}

export async function hasSecret(name: string): Promise<boolean> {
  const store = await readStore();
  return Boolean(store[name]);
}

export async function deleteSecret(name: string): Promise<void> {
  const store = await readStore();
  delete store[name];
  await writeStore(store);
}

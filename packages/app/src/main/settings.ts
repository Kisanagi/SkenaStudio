import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { app } from 'electron';
import { AppSettingsSchema, type AppSettings, type UpdateSettingsRequest } from '../shared/ipc.js';
import { normalizeTrustPath } from './security-utils.js';

export { normalizeTrustPath };

function getSettingsPath(): string {
  return join(app.getPath('userData'), 'skena-settings.json');
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await readFile(getSettingsPath(), 'utf-8');
    return AppSettingsSchema.parse(JSON.parse(raw));
  } catch {
    return AppSettingsSchema.parse({});
  }
}

export async function saveSettings(patch: UpdateSettingsRequest): Promise<AppSettings> {
  const current = await loadSettings();
  const merged = AppSettingsSchema.parse({ ...current, ...patch });
  const filePath = getSettingsPath();
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(merged, null, 2)}\n`, 'utf-8');
  return merged;
}

export async function addRecentProject(projectDir: string): Promise<AppSettings> {
  const current = await loadSettings();
  const next = [projectDir, ...current.recentProjects.filter((p) => p !== projectDir)].slice(0, 10);
  return saveSettings({ recentProjects: next });
}

export async function isProjectTrusted(projectDir: string): Promise<boolean> {
  const current = await loadSettings();
  const target = normalizeTrustPath(projectDir);
  return current.trustedProjects.some((p) => normalizeTrustPath(p) === target);
}

export async function setProjectTrust(projectDir: string, trusted: boolean): Promise<AppSettings> {
  const current = await loadSettings();
  const target = normalizeTrustPath(projectDir);
  const filtered = current.trustedProjects.filter((p) => normalizeTrustPath(p) !== target);
  const next = trusted ? [resolve(projectDir), ...filtered] : filtered;
  return saveSettings({ trustedProjects: next });
}

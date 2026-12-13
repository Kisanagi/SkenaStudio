import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { app } from 'electron';
import { AppSettingsSchema, type AppSettings, type UpdateSettingsRequest } from '../shared/ipc.js';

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

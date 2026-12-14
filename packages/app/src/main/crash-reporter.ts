import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { app } from 'electron';
import { loadSettings } from './settings.js';

async function appendLocalCrashLog(kind: string, detail: string): Promise<void> {
  try {
    const logsDir = join(app.getPath('userData'), 'logs');
    await mkdir(logsDir, { recursive: true });
    const entry = `[${new Date().toISOString()}] [${kind}] ${detail}\n`;
    await appendFile(join(logsDir, 'crash.log'), entry, 'utf-8');
  } catch {
    // Never throw from crash logger.
  }
}

const TELEMETRY_TIMEOUT_MS = 5000;

async function sendOptInTelemetry(kind: string, message: string): Promise<void> {
  const endpoint = process.env['SKENA_TELEMETRY_ENDPOINT'];
  if (!endpoint) return;
  const settings = await loadSettings();
  if (!settings.telemetryEnabled) return;

  try {
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind,
        appVersion: app.getVersion(),
        platform: process.platform,
        message: message.slice(0, 500),
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(TELEMETRY_TIMEOUT_MS),
    });
  } catch {
    // Non-blocking opt-in telemetry.
  }
}

export function initCrashHandling(): void {
  process.on('uncaughtException', (err) => {
    const detail = err.stack ?? err.message;
    void appendLocalCrashLog('uncaughtException', detail);
    void sendOptInTelemetry('uncaughtException', err.message);
  });

  process.on('unhandledRejection', (reason) => {
    const msg = reason instanceof Error ? (reason.stack ?? reason.message) : String(reason);
    void appendLocalCrashLog('unhandledRejection', msg);
    void sendOptInTelemetry('unhandledRejection', msg);
  });
}

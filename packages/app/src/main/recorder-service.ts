import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { RecorderEvent, StartRecorderRequest } from '../shared/ipc.js';

function resolveRecorderBinPath(): string {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    ...(resourcesPath ? [resolve(resourcesPath, 'recorder/bin.mjs')] : []),
    resolve(__dirname, '../../../recorder/dist/bin.js'),
    resolve(process.cwd(), 'packages/recorder/dist/bin.js'),
    resolve(process.cwd(), '../recorder/dist/bin.js'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    `Skena Recorder binary not found. Run "pnpm build" first. Checked: ${candidates.join(', ')}`,
  );
}

export class RecorderProcessService {
  private child: ChildProcess | null = null;

  isActive(): boolean {
    return this.child !== null;
  }

  start(req: StartRecorderRequest, onEvent: (ev: RecorderEvent) => void): void {
    if (this.child) {
      this.stop();
    }

    const binPath = resolveRecorderBinPath();
    const child = spawn(
      process.execPath,
      [binPath, '--url', req.url, '--browser', req.browser, '--mode', req.mode],
      {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    );
    this.child = child;

    let buffer = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf-8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          onEvent(JSON.parse(trimmed) as RecorderEvent);
        } catch {
          // Ignore non-JSON lines.
        }
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      const msg = chunk.toString('utf-8').trim();
      if (msg) {
        onEvent({ type: 'error', message: msg });
      }
    });

    child.on('close', () => {
      this.child = null;
      onEvent({ type: 'closed' });
    });
  }

  sendCommand(cmd: 'pause' | 'resume' | 'mode:spy' | 'mode:record' | 'stop'): void {
    if (!this.child?.stdin?.writable) return;
    this.child.stdin.write(`${cmd}\n`);
    if (cmd === 'stop') {
      this.child = null;
    }
  }

  stop(): void {
    if (!this.child) return;
    try {
      this.child.stdin?.write('stop\n');
    } catch {
      // Ignore write error.
    }
    this.child.kill();
    this.child = null;
  }
}

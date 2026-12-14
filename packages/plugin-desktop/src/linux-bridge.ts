import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DesktopAgentBridge } from './macos-bridge.js';
import type { DesktopUiNode } from './sidecar-client.js';

interface PendingReq {
  resolve: (data: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export function resolveLinuxAtspiScriptPath(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    ...(resourcesPath ? [resolve(resourcesPath, 'sidecar/skena_linux_atspi_agent.py')] : []),
    resolve(currentDir, '../sidecar/skena_linux_atspi_agent.py'),
    resolve(process.cwd(), 'packages/plugin-desktop/sidecar/skena_linux_atspi_agent.py'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`skena_linux_atspi_agent.py not found. Checked: ${candidates.join(', ')}`);
}

export class LinuxAtspiClient implements DesktopAgentBridge {
  readonly platform = 'linux';
  private child: ChildProcess | null = null;
  private buffer = '';
  private nextId = 1;
  private readonly pending = new Map<string, PendingReq>();
  private onRecordCb?: (node: DesktopUiNode) => void;

  start(onRecord?: (node: DesktopUiNode) => void): void {
    if (this.child) return;
    if (process.platform !== 'linux') {
      throw new Error('Linux AT-SPI2 desktop automation requires Linux.');
    }
    this.onRecordCb = onRecord;
    const scriptPath = resolveLinuxAtspiScriptPath();
    const child = spawn('python3', [scriptPath], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child;

    child.stdout?.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString('utf-8');
      const lines = this.buffer.split(/\r?\n/);
      this.buffer = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        try {
          const msg = JSON.parse(line) as {
            id?: string;
            ok?: boolean;
            data?: unknown;
            error?: string;
            event?: string;
            node?: DesktopUiNode;
          };
          if (msg.event === 'record' && msg.node) {
            this.onRecordCb?.(msg.node);
            continue;
          }
          if (msg.id && this.pending.has(msg.id)) {
            const entry = this.pending.get(msg.id)!;
            this.pending.delete(msg.id);
            clearTimeout(entry.timer);
            if (msg.ok) entry.resolve(msg.data);
            else entry.reject(new Error(msg.error ?? 'Linux AT-SPI2 command failed'));
          }
        } catch {
          // Ignore malformed stdout lines
        }
      }
    });

    child.on('close', () => {
      this.child = null;
      for (const entry of this.pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error('Linux AT-SPI2 sidecar exited unexpectedly'));
      }
      this.pending.clear();
    });
  }

  async send<T = unknown>(
    cmd: string,
    payload: Record<string, unknown> = {},
    timeoutMs = 15000,
  ): Promise<T> {
    if (!this.child || !this.child.stdin?.writable) {
      this.start(this.onRecordCb);
    }
    const id = String(this.nextId++);
    return new Promise<T>((res, rej) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rej(new Error(`Linux AT-SPI2 command "${cmd}" timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      this.pending.set(id, { resolve: (d) => res(d as T), reject: rej, timer });
      this.child!.stdin!.write(`${JSON.stringify({ id, cmd, ...payload })}\n`);
    });
  }

  async stop(): Promise<void> {
    if (!this.child) return;
    try {
      await this.send('shutdown', {}, 3000);
    } catch {
      // Force kill below
    }
    if (this.child) {
      this.child.kill();
      this.child = null;
    }
  }
}

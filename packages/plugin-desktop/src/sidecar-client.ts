import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface DesktopUiNode {
  name: string;
  automationId: string;
  controlType: string;
  className: string;
  pid: number;
  isEnabled: boolean;
  bounds: { x: number; y: number; width: number; height: number } | null;
}

interface PendingRequest {
  resolve: (data: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_COMMAND_TIMEOUT_MS = 15000;

export function resolveDesktopAgentPath(): string {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    ...(resourcesPath ? [resolve(resourcesPath, 'sidecar/SkenaDesktopAgent.exe')] : []),
    resolve(currentDir, '../sidecar/bin/SkenaDesktopAgent.exe'),
    resolve(process.cwd(), 'packages/plugin-desktop/sidecar/bin/SkenaDesktopAgent.exe'),
    resolve(process.cwd(), '../plugin-desktop/sidecar/bin/SkenaDesktopAgent.exe'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    `SkenaDesktopAgent.exe not found. Run "pnpm --filter @skena/plugin-desktop build:sidecar" on Windows. Checked: ${candidates.join(', ')}`,
  );
}

export class DesktopSidecarClient {
  private child: ChildProcess | null = null;
  private buffer = '';
  private nextId = 1;
  private readonly pending = new Map<string, PendingRequest>();
  private onRecordCallback?: (node: DesktopUiNode) => void;

  start(onRecord?: (node: DesktopUiNode) => void): void {
    if (this.child) return;
    if (process.platform !== 'win32') {
      throw new Error('Windows UI Automation desktop testing is only supported on Windows.');
    }

    this.onRecordCallback = onRecord;
    const exePath = resolveDesktopAgentPath();
    const child = spawn(exePath, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child;

    child.stdout?.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString('utf-8');
      const lines = this.buffer.split(/\r?\n/);
      this.buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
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
            this.onRecordCallback?.(msg.node);
            continue;
          }
          if (msg.id && this.pending.has(msg.id)) {
            const entry = this.pending.get(msg.id)!;
            this.pending.delete(msg.id);
            clearTimeout(entry.timer);
            if (msg.ok) entry.resolve(msg.data);
            else entry.reject(new Error(msg.error ?? 'Desktop sidecar command failed'));
          }
        } catch {
          // Ignore malformed stdout lines.
        }
      }
    });

    child.on('close', () => {
      this.child = null;
      for (const entry of this.pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error('Desktop sidecar process exited unexpectedly'));
      }
      this.pending.clear();
    });
  }

  async send<T = unknown>(
    cmd: string,
    payload: Record<string, unknown> = {},
    timeoutMs = DEFAULT_COMMAND_TIMEOUT_MS,
  ): Promise<T> {
    if (!this.child || !this.child.stdin?.writable) {
      this.start(this.onRecordCallback);
    }

    const id = String(this.nextId++);
    return new Promise<T>((resolvePromise, rejectPromise) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rejectPromise(new Error(`Desktop sidecar command "${cmd}" timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (data) => resolvePromise(data as T),
        reject: rejectPromise,
        timer,
      });

      this.child!.stdin!.write(`${JSON.stringify({ id, cmd, ...payload })}\n`);
    });
  }

  async stop(): Promise<void> {
    if (!this.child) return;
    try {
      await this.send('shutdown', {}, 3000);
    } catch {
      // Force kill below if shutdown did not respond cleanly.
    }
    if (this.child) {
      this.child.kill();
      this.child = null;
    }
  }
}

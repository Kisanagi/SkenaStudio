import { spawn, type ChildProcess } from 'node:child_process';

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

export class JsonStdioProcessClient {
  private child: ChildProcess | null = null;
  private buffer = '';
  private nextId = 1;
  private readonly pending = new Map<string, PendingRequest>();
  private onRecordCb?: (node: DesktopUiNode) => void;

  constructor(
    private readonly config: {
      label: string;
      requiredPlatform: NodeJS.Platform;
      platformErrorMessage: string;
      resolveLaunch: () => { command: string; args: string[] };
    },
  ) {}

  start(onRecord?: (node: DesktopUiNode) => void): void {
    if (this.child) return;
    if (process.platform !== this.config.requiredPlatform) {
      throw new Error(this.config.platformErrorMessage);
    }

    this.onRecordCb = onRecord;
    const { command, args } = this.config.resolveLaunch();
    const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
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
            this.onRecordCb?.(msg.node);
            continue;
          }
          if (msg.id && this.pending.has(msg.id)) {
            const entry = this.pending.get(msg.id)!;
            this.pending.delete(msg.id);
            clearTimeout(entry.timer);
            if (msg.ok) entry.resolve(msg.data);
            else entry.reject(new Error(msg.error ?? `${this.config.label} command failed`));
          }
        } catch {
          // Ignore non-JSON stdout lines from native host libraries.
        }
      }
    });

    child.on('close', () => {
      this.child = null;
      for (const entry of this.pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error(`${this.config.label} exited unexpectedly`));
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
        rej(new Error(`${this.config.label} command "${cmd}" timed out after ${timeoutMs}ms`));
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
      // Proceed to force kill below.
    }
    if (this.child) {
      this.child.kill();
      this.child = null;
    }
  }
}

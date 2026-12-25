import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseEvent, type EngineEvent } from '@skena/core';
import type { DebugCommand, RunnerExitPayload, StartRunRequest } from '../shared/ipc.js';

function resolveCliBinPath(): string {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    ...(resourcesPath ? [resolve(resourcesPath, 'cli/bin.mjs')] : []),
    resolve(__dirname, '../../../cli/dist/bin.js'),
    resolve(process.cwd(), 'packages/cli/dist/bin.js'),
    resolve(process.cwd(), '../cli/dist/bin.js'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `Skena CLI binary not found. Run "pnpm build" first. Checked: ${candidates.join(', ')}`,
  );
}

export class RunnerService {
  private child: ChildProcess | null = null;

  isRunning(): boolean {
    return this.child !== null;
  }

  start(
    req: StartRunRequest & {
      browserExecutablePath?: string;
      selfHealingEnabled?: boolean;
      grid?: {
        provider: string;
        wsEndpoint?: string;
        username?: string;
        accessKey?: string;
      };
    },
    callbacks: {
      onEvent: (event: EngineEvent) => void;
      onExit: (payload: RunnerExitPayload) => void;
    },
  ): void {
    if (this.child) {
      throw new Error('A test run is already in progress');
    }

    const cliBin = resolveCliBinPath();
    const reportFolderName = new Date().toISOString().replace(/[:.]/g, '-');
    const reportDir = join(resolve(req.projectDir), 'Reports', reportFolderName);
    const reportRelHtmlPath = `Reports/${reportFolderName}/report.html`;

    const args = [
      cliBin,
      'run',
      req.suiteRef,
      '--project',
      req.projectDir,
      '--browser',
      req.browser,
      '--profile',
      req.profile,
      '--report-dir',
      reportDir,
      '--ndjson',
    ];
    if (req.targetType === 'case') {
      args.push('--case');
    }
    if (req.fromStepId) {
      args.push('--from-step', req.fromStepId);
    }
    if (req.stepIds && req.stepIds.length > 0) {
      args.push('--steps', req.stepIds.join(','));
    }
    if (req.debug) {
      args.push('--debug');
      if (req.breakpoints && req.breakpoints.length > 0) {
        args.push('--breakpoints', req.breakpoints.join(','));
      }
      if (req.startPaused) {
        args.push('--start-paused');
      }
    }
    if (req.headed) {
      args.push('--headed');
    }
    if (req.browserExecutablePath?.trim()) {
      args.push('--executable-path', req.browserExecutablePath.trim());
    }
    if (req.selfHealingEnabled === false) {
      args.push('--no-self-healing');
    }
    if (req.grid?.provider) {
      args.push('--grid-provider', req.grid.provider);
      if (req.grid.wsEndpoint) args.push('--grid-url', req.grid.wsEndpoint);
      if (req.grid.username) args.push('--grid-user', req.grid.username);
    }

    const childEnv: NodeJS.ProcessEnv = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
    if (req.grid?.accessKey) {
      childEnv['SKENA_GRID_KEY'] = req.grid.accessKey;
    }

    const child = spawn(process.execPath, args, {
      cwd: req.projectDir,
      env: childEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.child = child;

    let stdoutBuffer = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      stdoutBuffer += chunk.toString('utf-8');
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          callbacks.onEvent(parseEvent(trimmed));
        } catch {
          callbacks.onEvent({
            type: 'log',
            timestamp: new Date().toISOString(),
            level: 'info',
            message: trimmed,
          });
        }
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf-8').trim();
      if (text) {
        callbacks.onEvent({
          type: 'log',
          timestamp: new Date().toISOString(),
          level: 'error',
          message: text,
        });
      }
    });

    child.on('close', (code) => {
      const tail = stdoutBuffer.trim();
      stdoutBuffer = '';
      if (tail) {
        try {
          callbacks.onEvent(parseEvent(tail));
        } catch {
          callbacks.onEvent({
            type: 'log',
            timestamp: new Date().toISOString(),
            level: 'info',
            message: tail,
          });
        }
      }
      this.child = null;
      const htmlPath = join(reportDir, 'report.html');
      callbacks.onExit({
        code,
        reportDir,
        htmlReportPath: existsSync(htmlPath) ? reportRelHtmlPath : null,
      });
    });

    child.on('error', (err) => {
      this.child = null;
      callbacks.onEvent({
        type: 'log',
        timestamp: new Date().toISOString(),
        level: 'error',
        message: `Runner process error: ${err.message}`,
      });
      callbacks.onExit({
        code: 2,
        reportDir,
        htmlReportPath: null,
      });
    });
  }

  sendDebugCommand(cmd: DebugCommand): void {
    if (!this.child || !this.child.stdin || this.child.stdin.destroyed) {
      throw new Error('No active debug session');
    }
    this.child.stdin.write(`${JSON.stringify(cmd)}\n`);
  }

  stop(): boolean {
    if (!this.child) {
      return false;
    }
    const child = this.child;
    this.child = null;
    if (process.platform === 'win32' && child.pid) {
      spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      }).unref();
    } else {
      child.kill();
    }
    return true;
  }
}

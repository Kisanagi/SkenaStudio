import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runCli } from './index.js';

const repoRoot = resolve(import.meta.dirname, '../../..');
const demoProjectDir = join(repoRoot, 'examples', 'demo-project');
const fixtureHtmlPath = join(repoRoot, 'examples', 'fixture-site', 'index.html');

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const html = await readFile(fixtureHtmlPath, 'utf-8');
  server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  await new Promise<void>((resolveListen) => {
    server.listen(0, '127.0.0.1', () => resolveListen());
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind local fixture HTTP server');
  }
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolveClose, rejectClose) => {
    server.close((err) => (err ? rejectClose(err) : resolveClose()));
  });
});

describe('@skena/cli E2E', () => {
  it('validates examples/demo-project with exit code 0', async () => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await runCli(['validate', demoProjectDir], {
      stdout: (l) => out.push(l),
      stderr: (l) => err.push(l),
    });
    expect(code).toBe(0);
    expect(out.join('\n')).toContain('Demo Project');
  });

  it('initializes a new project and validates it', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'skena-init-'));
    try {
      const out: string[] = [];
      const err: string[] = [];
      const initCode = await runCli(['init', tempDir, '--name', 'Starter'], {
        stdout: (l) => out.push(l),
        stderr: (l) => err.push(l),
      });
      expect(initCode).toBe(0);

      const valCode = await runCli(['validate', tempDir], {
        stdout: (l) => out.push(l),
        stderr: (l) => err.push(l),
      });
      expect(valCode).toBe(0);
      expect(out.join('\n')).toContain('Starter');
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it('runs smoke suite against local fixture site and generates JSON, JUnit, and HTML reports', async () => {
    const reportDir = await mkdtemp(join(tmpdir(), 'skena-report-pass-'));
    try {
      const out: string[] = [];
      const err: string[] = [];
      const code = await runCli(
        [
          'run',
          'Test Suites/smoke.suite.json',
          '--project',
          demoProjectDir,
          '--browser',
          'chromium',
          '--profile',
          'default',
          '--report-dir',
          reportDir,
          '--trace',
          '--video',
          '--var',
          `baseUrl=${baseUrl}`,
        ],
        {
          stdout: (l) => out.push(l),
          stderr: (l) => err.push(l),
        },
      );

      expect(err).toEqual([]);
      expect(code).toBe(0);
      expect(existsSync(join(reportDir, 'report.json'))).toBe(true);
      expect(existsSync(join(reportDir, 'junit.xml'))).toBe(true);
      expect(existsSync(join(reportDir, 'report.html'))).toBe(true);

      const traces = await readdir(join(reportDir, 'traces'));
      expect(traces.some((f) => f.endsWith('.zip'))).toBe(true);
      const videos = await readdir(join(reportDir, 'videos'));
      expect(videos.some((f) => f.endsWith('.webm'))).toBe(true);

      const html = await readFile(join(reportDir, 'report.html'), 'utf-8');
      expect(html).toContain('Smoke Suite');
      expect(html).toContain('PASSED');
      expect(html).toContain('Trace (.zip)');
      expect(html).toContain('Video (.webm)');
    } finally {
      await rm(reportDir, { recursive: true, force: true });
    }
  }, 60000);

  it('returns exit code 1 and captures failure screenshot when login fails', async () => {
    const reportDir = await mkdtemp(join(tmpdir(), 'skena-report-fail-'));
    try {
      const out: string[] = [];
      const err: string[] = [];
      const code = await runCli(
        [
          'run',
          'Test Suites/smoke.suite.json',
          '--project',
          demoProjectDir,
          '--report-dir',
          reportDir,
          '--var',
          `baseUrl=${baseUrl}`,
          '--var',
          'password=wrong',
        ],
        {
          stdout: (l) => out.push(l),
          stderr: (l) => err.push(l),
        },
      );

      expect(code).toBe(1);
      const screenshots = await readdir(join(reportDir, 'screenshots'));
      expect(screenshots.some((f) => f.endsWith('.png'))).toBe(true);
    } finally {
      await rm(reportDir, { recursive: true, force: true });
    }
  }, 60000);

  it('runs a single Test Case directly and supports interactive --debug over stdin/stdout NDJSON', async () => {
    const reportDir = await mkdtemp(join(tmpdir(), 'skena-debug-e2e-'));
    try {
      const cliBin = join(repoRoot, 'packages', 'cli', 'dist', 'bin.js');
      const child = spawn(
        process.execPath,
        [
          cliBin,
          'run',
          'Test Cases/login.tc.json',
          '--case',
          '--project',
          demoProjectDir,
          '--report-dir',
          reportDir,
          '--var',
          `baseUrl=${baseUrl}`,
          '--debug',
          '--breakpoints',
          'step-2',
          '--ndjson',
        ],
        { stdio: ['pipe', 'pipe', 'pipe'] },
      );

      const pausedSteps: string[] = [];
      let pausedBaseUrl: unknown;
      let stdoutBuf = '';

      const exitCode = await new Promise<number | null>((resolveExit, rejectExit) => {
        child.stdout.on('data', (chunk: Buffer) => {
          stdoutBuf += chunk.toString('utf-8');
          const lines = stdoutBuf.split(/\r?\n/);
          stdoutBuf = lines.pop() ?? '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const ev = JSON.parse(trimmed) as {
                type: string;
                stepId?: string;
                variables?: Record<string, unknown>;
              };
              if (ev.type === 'debug:paused' && ev.stepId) {
                pausedSteps.push(ev.stepId);
                if (ev.stepId === 'step-2') {
                  pausedBaseUrl = ev.variables?.baseUrl;
                  child.stdin.write(`${JSON.stringify({ type: 'stepOver' })}\n`);
                } else {
                  child.stdin.write(`${JSON.stringify({ type: 'resume' })}\n`);
                }
              }
            } catch {
              // ignore non-JSON lines
            }
          }
        });
        child.on('error', rejectExit);
        child.on('close', resolveExit);
      });

      expect(exitCode).toBe(0);
      expect(pausedSteps).toEqual(['step-2', 'step-3']);
      expect(pausedBaseUrl).toBe(baseUrl);
    } finally {
      await rm(reportDir, { recursive: true, force: true });
    }
  }, 60000);
});

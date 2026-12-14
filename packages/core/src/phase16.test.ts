import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { analyzeProjectReports } from './analytics.js';
import { sendRunNotification } from './integrations/notifications.js';
import { publishToTracker } from './integrations/trackers.js';
import { loadProjectPlugins } from './plugin-sdk.js';
import { KeywordRegistry } from './registry.js';
import type { SuiteRunResult } from './types.js';

let server: Server;
let baseUrl: string;
const receivedRequests: Array<{ method: string; url: string; body: string }> = [];

const SAMPLE_RESULT: SuiteRunResult = {
  suiteId: 'suite-smoke',
  suiteName: 'Smoke Suite',
  projectName: 'Skena Demo',
  browser: 'chromium',
  profile: 'default',
  status: 'failed',
  startedAt: '2026-12-14T00:00:00Z',
  finishedAt: '2026-12-14T00:00:02Z',
  durationMs: 2000,
  cases: [
    {
      caseId: 'tc-101',
      caseName: 'Login OK',
      status: 'passed',
      durationMs: 800,
      attempts: 1,
      steps: [],
    },
    {
      caseId: 'tc-102',
      caseName: 'Checkout Fail',
      status: 'failed',
      durationMs: 1200,
      attempts: 1,
      steps: [
        {
          stepId: 's1',
          keyword: 'verifyText',
          status: 'failed',
          durationMs: 100,
          error: 'Expected Total $10',
        },
      ],
    },
  ],
};

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => {
      body += c.toString('utf-8');
    });
    req.on('end', () => {
      receivedRequests.push({ method: req.method ?? 'GET', url: req.url ?? '/', body });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: '99', key: 'QA-42', ok: true }));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Bind failed');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

describe('Fase 16 — Trackers, Notifications, Analytics & Plugin SDK', () => {
  it('publishes execution results to Jira, TestRail, Xray, and Azure DevOps', async () => {
    const jira = await publishToTracker(
      { provider: 'jira', baseUrl, username: 'qa@demo', token: 'tok', projectKey: 'QA' },
      SAMPLE_RESULT,
    );
    expect(jira.ok).toBe(true);
    expect(jira.createdId).toBe('QA-42');

    const tr = await publishToTracker(
      { provider: 'testrail', baseUrl, username: 'qa@demo', token: 'tok', testRailRunId: '7' },
      SAMPLE_RESULT,
    );
    expect(tr.ok).toBe(true);

    const xray = await publishToTracker(
      { provider: 'xray', baseUrl, token: 'tok', projectKey: 'QA' },
      { ...SAMPLE_RESULT, suiteName: 'Login & <Checkout>' },
    );
    expect(xray.ok).toBe(true);
    const xrayReq = receivedRequests.find((r) => r.url.includes('/import/execution/junit'));
    expect(xrayReq?.body).toContain('Login &amp; &lt;Checkout&gt;');

    const ado = await publishToTracker(
      { provider: 'azure-devops', baseUrl, token: 'tok', azureProject: 'SkenaProj' },
      SAMPLE_RESULT,
    );
    expect(ado.ok).toBe(true);
    expect(ado.createdId).toBe('99');
  });

  it('dispatches Slack, Teams, Discord, and Email notifications', async () => {
    for (const channel of ['slack', 'teams', 'discord', 'email'] as const) {
      const res = await sendRunNotification(
        {
          channel,
          webhookUrl: `${baseUrl}/hook/${channel}`,
          emailFrom: 'bot@skena.dev',
          emailTo: 'team@skena.dev',
        },
        SAMPLE_RESULT,
      );
      expect(res.ok).toBe(true);
    }
    expect(receivedRequests.some((r) => r.url === '/hook/slack')).toBe(true);
    expect(receivedRequests.some((r) => r.url === '/hook/teams')).toBe(true);
    expect(receivedRequests.some((r) => r.url === '/hook/discord')).toBe(true);
    expect(receivedRequests.some((r) => r.url === '/hook/email')).toBe(true);
  });

  it('computes pass-rate trend, average duration, and flaky test scores from Reports/*/report.json', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-analytics-'));
    try {
      const makeRun = async (id: string, startedAt: string, flakyStatus: 'passed' | 'failed') => {
        const rDir = join(dir, 'Reports', id);
        await mkdir(rDir, { recursive: true });
        const rep: SuiteRunResult = {
          ...SAMPLE_RESULT,
          startedAt,
          status: flakyStatus,
          cases: [
            {
              caseId: 'c1',
              caseName: 'Stable Case',
              status: 'passed',
              durationMs: 200,
              attempts: 1,
              steps: [],
            },
            {
              caseId: 'c2',
              caseName: 'Flaky Case',
              status: flakyStatus,
              durationMs: 900,
              attempts: 1,
              steps: [],
            },
          ],
        };
        await writeFile(join(rDir, 'report.json'), JSON.stringify(rep), 'utf-8');
      };

      await makeRun('run-1', '2026-12-01T01:00:00Z', 'passed');
      await makeRun('run-2', '2026-12-02T01:00:00Z', 'failed');
      await makeRun('run-3', '2026-12-03T01:00:00Z', 'passed');

      const summary = await analyzeProjectReports(dir);
      expect(summary.totalRuns).toBe(3);
      expect(summary.recentTrend).toHaveLength(3);
      expect(summary.flakyCases).toHaveLength(1);
      expect(summary.flakyCases[0]?.caseName).toBe('Flaky Case');
      expect(summary.flakyCases[0]?.flakinessScore).toBe(100);
      expect(summary.slowestCases[0]?.caseName).toBe('Flaky Case');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('loads external TypeScript plugins via loadProjectPlugins and registers their keywords', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-plugin-sdk-'));
    try {
      await mkdir(join(dir, 'Plugins'), { recursive: true });
      await writeFile(
        join(dir, 'Plugins', 'hello-plugin.ts'),
        `export default {
          id: 'local-hello',
          name: 'Hello Plugin',
          version: '1.0.0',
          register(registry: { register: (def: unknown) => void }) {
            registry.register({
              name: 'plugin.hello',
              category: 'custom',
              description: 'Say hello',
              argsSchema: { parse: (v: unknown) => v },
              execute: async () => ({ status: 'passed', message: 'hello from plugin' }),
            });
          },
        };`,
        'utf-8',
      );

      const registry = new KeywordRegistry();
      const loaded = await loadProjectPlugins(dir, ['Plugins/hello-plugin.ts'], registry);
      expect(loaded.plugins).toHaveLength(1);
      expect(registry.has('plugin.hello')).toBe(true);

      await expect(loadProjectPlugins(dir, ['../../outside.ts'], registry)).rejects.toThrow(
        /escapes project directory/i,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

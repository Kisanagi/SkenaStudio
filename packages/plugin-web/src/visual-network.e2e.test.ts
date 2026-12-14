import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KeywordRegistry, loadProject, runSingleTestCase } from '@skena/core';
import { ProjectConfigSchema } from '@skena/schema';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerWebPlugin, resolveGridTarget } from './index.js';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createServer((req, res) => {
    const url = req.url ?? '/';
    if (url === '/api/data') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ source: 'real-server' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html>
      <html>
        <body style="margin:0;padding:24px;background:#ffffff;font-family:sans-serif">
          <h1 id="title">Skena Visual Box</h1>
          <div id="box" style="width:120px;height:60px;background:#12b76a;color:#fff;padding:10px">OK</div>
          <button id="fetchBtn" onclick="fetch('/api/data').then(r=>r.json()).then(d=>{document.getElementById('out').textContent=d.source})">Fetch</button>
          <pre id="out">idle</pre>
        </body>
      </html>`);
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

describe('Fase 13.3/13.4 Visual Regression, Network Mocking, HAR & Grid URL builder', () => {
  it('resolves remote grid endpoints cleanly for BrowserStack, LambdaTest, CDP, and Playwright Grid', () => {
    const bs = resolveGridTarget(
      { provider: 'browserstack', username: 'u1', accessKey: 'k1' },
      'chromium',
    );
    expect(bs.mode).toBe('playwright');
    expect(bs.wsEndpoint).toContain('cdp.browserstack.com/playwright');
    expect(decodeURIComponent(bs.wsEndpoint)).toContain('"browserstack.username":"u1"');

    const lt = resolveGridTarget(
      { provider: 'lambdatest', username: 'u2', accessKey: 'k2' },
      'firefox',
    );
    expect(lt.wsEndpoint).toContain('cdp.lambdatest.com/playwright');

    const cdp = resolveGridTarget(
      { provider: 'cdp', wsEndpoint: 'http://127.0.0.1:9222' },
      'chromium',
    );
    expect(cdp.mode).toBe('cdp');
    expect(cdp.wsEndpoint).toBe('http://127.0.0.1:9222');
  });

  it('mocks network responses, records HAR, logs requests, and detects visual regressions', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-visual-net-'));
    try {
      await Promise.all([
        mkdir(join(dir, 'Profiles'), { recursive: true }),
        mkdir(join(dir, 'Test Cases'), { recursive: true }),
      ]);
      await writeFile(
        join(dir, 'project.json'),
        JSON.stringify(ProjectConfigSchema.parse({ name: 'VisualNet' })),
      );
      await writeFile(
        join(dir, 'Profiles', 'default.json'),
        JSON.stringify({ name: 'default', variables: { baseUrl } }),
      );

      // Case 1: Network mock + waitForNetworkRequest + getNetworkLog + baseline visual snapshot
      await writeFile(
        join(dir, 'Test Cases', 'net-visual.tc.json'),
        JSON.stringify({
          id: 'tc-net-visual',
          name: 'Network Mock & Visual Baseline',
          steps: [
            { id: 's1', keyword: 'openBrowser', args: { url: '${baseUrl}/' } },
            {
              id: 's2',
              keyword: 'mockNetwork',
              args: { urlPattern: '**/api/data', status: 200, body: { source: 'mocked-by-skena' } },
            },
            { id: 's3', keyword: 'click', args: { selector: '#fetchBtn' } },
            {
              id: 's4',
              keyword: 'verifyText',
              args: { selector: '#out', expected: 'mocked-by-skena' },
            },
            {
              id: 's5',
              keyword: 'getNetworkLog',
              args: { urlContains: '/api/data', saveAs: 'netHits' },
            },
            { id: 's6', keyword: 'clearNetworkMocks', args: {} },
            {
              id: 's7',
              keyword: 'verifyVisualSnapshot',
              args: { name: 'green-box', selector: '#box' },
            },
            // Second compare immediately should match 0% diff
            {
              id: 's8',
              keyword: 'verifyVisualSnapshot',
              args: { name: 'green-box', selector: '#box', threshold: 0.01 },
            },
            { id: 's9', keyword: 'closeBrowser', args: {} },
          ],
        }),
      );

      // Case 2: Mutate box color via JS and verify visual diff fails cleanly
      await writeFile(
        join(dir, 'Test Cases', 'visual-fail.tc.json'),
        JSON.stringify({
          id: 'tc-visual-fail',
          name: 'Visual Regression Fail Check',
          steps: [
            { id: 'f1', keyword: 'openBrowser', args: { url: '${baseUrl}/' } },
            {
              id: 'f2',
              keyword: 'executeJS',
              args: { script: "document.getElementById('box').style.background = '#ef4444';" },
            },
            {
              id: 'f3',
              keyword: 'verifyVisualSnapshot',
              args: { name: 'green-box', selector: '#box', threshold: 0.01 },
            },
            { id: 'f4', keyword: 'closeBrowser', args: {} },
          ],
        }),
      );

      const project = await loadProject(dir);
      const registry = new KeywordRegistry();
      registerWebPlugin(registry);

      const passRes = await runSingleTestCase({
        project,
        caseRef: 'Test Cases/net-visual.tc.json',
        registry,
        recordHar: true,
      });
      expect(passRes.status).toBe('passed');
      expect(passRes.cases[0]?.harPath).toBeTruthy();
      expect(existsSync(passRes.cases[0]!.harPath!)).toBe(true);
      expect(passRes.visualDiffs?.length).toBe(2);
      expect(passRes.visualDiffs?.[0]?.isNewBaseline).toBe(true);
      expect(passRes.visualDiffs?.[1]?.mismatchRatio).toBe(0);

      const failRes = await runSingleTestCase({
        project,
        caseRef: 'Test Cases/visual-fail.tc.json',
        registry,
      });
      expect(failRes.status).toBe('failed');
      expect(failRes.visualDiffs?.[0]?.passed).toBe(false);
      expect(failRes.visualDiffs?.[0]?.mismatchRatio).toBeGreaterThan(0.5);
      expect(
        failRes.visualDiffs?.[0]?.diffPath && existsSync(failRes.visualDiffs[0].diffPath),
      ).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 30000);
});

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KeywordRegistry, loadProject, runTestSuite } from '@skena/core';
import { ProjectConfigSchema, TestSuiteSchema } from '@skena/schema';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerWebPlugin } from './index.js';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html><body>
      <button id="renamed-submit-btn" data-testid="submit-btn" onclick="document.getElementById('msg').textContent='Healed OK'">Continue</button>
      <div id="msg" data-testid="msg"></div>
    </body></html>`);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Bind failed');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

describe('@skena/plugin-web self-healing', () => {
  it('automatically heals broken primary selector using fallback candidate and records healing event', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-heal-'));
    try {
      await Promise.all([
        mkdir(join(dir, 'Profiles'), { recursive: true }),
        mkdir(join(dir, 'Object Repository'), { recursive: true }),
        mkdir(join(dir, 'Test Cases'), { recursive: true }),
        mkdir(join(dir, 'Test Suites'), { recursive: true }),
      ]);

      await writeFile(
        join(dir, 'project.json'),
        JSON.stringify(ProjectConfigSchema.parse({ name: 'SelfHeal Demo' })),
      );
      await writeFile(
        join(dir, 'Profiles', 'default.json'),
        JSON.stringify({ name: 'default', variables: { baseUrl } }),
      );
      await writeFile(
        join(dir, 'Object Repository', 'btnContinue.obj.json'),
        JSON.stringify({
          id: 'btnContinue',
          name: 'Continue Button',
          selectors: [
            { type: 'id', value: 'old-broken-id', score: 0.98 },
            { type: 'role', value: "button[name='Continue']", score: 0.85 },
          ],
          frame: null,
        }),
      );
      await writeFile(
        join(dir, 'Test Cases', 'heal.tc.json'),
        JSON.stringify({
          id: 'tc-heal',
          name: 'Heal Click',
          steps: [
            { id: 's1', keyword: 'openBrowser', args: { url: '${baseUrl}' } },
            { id: 's2', keyword: 'click', args: { objectId: 'btnContinue' } },
            { id: 's3', keyword: 'verifyText', args: { selector: '#msg', expected: 'Healed OK' } },
          ],
        }),
      );
      await writeFile(
        join(dir, 'Test Suites', 'heal.suite.json'),
        JSON.stringify(
          TestSuiteSchema.parse({
            id: 'suite-heal',
            name: 'Heal Suite',
            testCases: ['Test Cases/heal.tc.json'],
          }),
        ),
      );

      const project = await loadProject(dir);
      const registry = new KeywordRegistry();
      registerWebPlugin(registry);

      const result = await runTestSuite({
        project,
        suiteRef: 'Test Suites/heal.suite.json',
        registry,
        selfHealing: true,
        headless: true,
      });

      expect(result.status).toBe('passed');
      expect(result.healedSelectors).toHaveLength(1);
      expect(result.healedSelectors?.[0]?.objectId).toBe('btnContinue');
      expect(result.healedSelectors?.[0]?.originalSelector.value).toBe('old-broken-id');
      expect(result.healedSelectors?.[0]?.healedSelector.type).toBe('role');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 45000);
});

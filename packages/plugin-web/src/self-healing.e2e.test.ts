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
    res.end(`<!doctype html><html><head><style>
      .single-products { position: relative; width: 200px; height: 100px; border: 1px solid #ccc; }
      .product-overlay { position: absolute; bottom: 0; left: 0; width: 100%; height: 0; overflow: hidden; background: rgba(0,0,0,0.5); transition: height 250ms ease 0s; }
      .overlay-content { position: absolute; bottom: 0; width: 100%; text-align: center; padding: 10px 0; }
      .single-products:hover .product-overlay { height: 100%; }
    </style></head><body>
      <button id="renamed-submit-btn" data-testid="submit-btn" onclick="document.getElementById('msg').textContent='Healed OK'">Continue</button>
      <div id="msg" data-testid="msg"></div>
      <form id="login-form">
        <input type="email" name="email" data-qa="login-email" placeholder="Email Address" oninput="document.getElementById('email-out').textContent=this.value" />
      </form>
      <form id="signup-form">
        <input type="email" name="email" data-qa="signup-email" placeholder="Email Address" />
      </form>
      <input type="email" id="subscribe_email" placeholder="Your email address" />
      <div id="email-out"></div>
      <div class="single-products" id="card-1">
        <div class="productinfo">
          <a href="#p1" onclick="document.getElementById('cart-out').textContent='Added info'">Add to cart</a>
        </div>
        <div class="product-overlay">
          <div class="overlay-content">
            <a href="#p1-overlay" onclick="document.getElementById('cart-out').textContent='Added overlay'">Add to cart</a>
          </div>
        </div>
      </div>
      <div class="single-products" id="card-2">
        <div class="productinfo">
          <a href="#p2">Add to cart</a>
        </div>
      </div>
      <div id="cart-out"></div>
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

  it('automatically heals ambiguous primary selector (strict mode violation) to unique fallback candidate', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-heal-ambiguous-'));
    try {
      await Promise.all([
        mkdir(join(dir, 'Profiles'), { recursive: true }),
        mkdir(join(dir, 'Object Repository'), { recursive: true }),
        mkdir(join(dir, 'Test Cases'), { recursive: true }),
        mkdir(join(dir, 'Test Suites'), { recursive: true }),
      ]);

      await writeFile(
        join(dir, 'project.json'),
        JSON.stringify(ProjectConfigSchema.parse({ name: 'SelfHeal Ambiguous Demo' })),
      );
      await writeFile(
        join(dir, 'Profiles', 'default.json'),
        JSON.stringify({ name: 'default', variables: { baseUrl } }),
      );
      await writeFile(
        join(dir, 'Object Repository', 'inputEmail.obj.json'),
        JSON.stringify({
          id: 'inputEmail',
          name: 'Email Input',
          selectors: [
            { type: 'placeholder', value: 'Email Address', score: 0.84 },
            { type: 'css', value: "input[name='email']", score: 0.82 },
            { type: 'css', value: '#login-form > input', score: 0.72 },
          ],
          frame: null,
        }),
      );
      await writeFile(
        join(dir, 'Test Cases', 'heal-ambiguous.tc.json'),
        JSON.stringify({
          id: 'tc-heal-ambiguous',
          name: 'Heal Ambiguous SetText',
          steps: [
            { id: 's1', keyword: 'openBrowser', args: { url: '${baseUrl}' } },
            {
              id: 's2',
              keyword: 'setText',
              args: { objectId: 'inputEmail', text: 'user@example.com' },
            },
            {
              id: 's3',
              keyword: 'verifyText',
              args: { selector: '#email-out', expected: 'user@example.com' },
            },
          ],
        }),
      );
      await writeFile(
        join(dir, 'Test Suites', 'heal.suite.json'),
        JSON.stringify(
          TestSuiteSchema.parse({
            id: 'suite-heal-ambiguous',
            name: 'Heal Ambiguous Suite',
            testCases: ['Test Cases/heal-ambiguous.tc.json'],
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
      expect(result.healedSelectors?.[0]?.objectId).toBe('inputEmail');
      expect(result.healedSelectors?.[0]?.originalSelector.type).toBe('placeholder');
      expect(result.healedSelectors?.[0]?.healedSelector.value).toBe('#login-form > input');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 45000);

  it('reveals hover-only overlay target by hovering its visible ancestor during self-healing', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-heal-hover-'));
    try {
      await Promise.all([
        mkdir(join(dir, 'Profiles'), { recursive: true }),
        mkdir(join(dir, 'Object Repository'), { recursive: true }),
        mkdir(join(dir, 'Test Cases'), { recursive: true }),
        mkdir(join(dir, 'Test Suites'), { recursive: true }),
      ]);

      await writeFile(
        join(dir, 'project.json'),
        JSON.stringify(ProjectConfigSchema.parse({ name: 'SelfHeal Hover Demo' })),
      );
      await writeFile(
        join(dir, 'Profiles', 'default.json'),
        JSON.stringify({ name: 'default', variables: { baseUrl } }),
      );
      await writeFile(
        join(dir, 'Object Repository', 'linkAddToCart.obj.json'),
        JSON.stringify({
          id: 'linkAddToCart',
          name: 'Add to cart',
          selectors: [
            { type: 'role', value: "link[name='Add to cart']", score: 0.95 },
            { type: 'css', value: '#card-1 .product-overlay .overlay-content a', score: 0.55 },
          ],
          frame: null,
        }),
      );
      await writeFile(
        join(dir, 'Test Cases', 'heal-hover.tc.json'),
        JSON.stringify({
          id: 'tc-heal-hover',
          name: 'Heal Hover Overlay Click',
          steps: [
            { id: 's1', keyword: 'openBrowser', args: { url: '${baseUrl}' } },
            { id: 's2', keyword: 'click', args: { objectId: 'linkAddToCart' } },
            {
              id: 's3',
              keyword: 'verifyText',
              args: { selector: '#cart-out', expected: 'Added overlay' },
            },
          ],
        }),
      );
      await writeFile(
        join(dir, 'Test Suites', 'heal.suite.json'),
        JSON.stringify(
          TestSuiteSchema.parse({
            id: 'suite-heal-hover',
            name: 'Heal Hover Suite',
            testCases: ['Test Cases/heal-hover.tc.json'],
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
      expect(result.healedSelectors?.[0]?.objectId).toBe('linkAddToCart');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 45000);
});

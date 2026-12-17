import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KeywordRegistry, loadProject, runTestSuite } from '@skena/core';
import { registerWebPlugin } from '@skena/plugin-web';
import { ProjectConfigSchema, TestSuiteSchema } from '@skena/schema';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildRecordedArtifacts,
  IncomingBindingPayloadSchema,
  RecorderSession,
} from './session.js';

let server: Server;
let baseUrl: string;

const SITE_1_LOGIN = `<!doctype html><html><body>
  <form id="f">
    <input id="u" data-testid="user" type="text" />
    <input id="p" data-testid="pass" type="password" />
    <button id="go" type="button" onclick="document.getElementById('out').textContent='Hello '+document.getElementById('u').value">Sign in</button>
  </form>
  <div id="out" data-testid="out"></div>
</body></html>`;

const SITE_2_IFRAME_INNER = `<!doctype html><html><body>
  <button id="inside-btn" data-testid="inside-btn" onclick="this.textContent='Clicked Inside'">Press Me</button>
</body></html>`;

const SITE_2_FORM = `<!doctype html><html><body>
  <select id="plan" data-testid="plan">
    <option value="free">Free</option>
    <option value="pro">Pro</option>
  </select>
  <input id="agree" data-testid="agree" type="checkbox" />
  <iframe id="child-frame" src="/site2-inner"></iframe>
</body></html>`;

const SITE_3_MAIN = `<!doctype html><html><body>
  <a id="open-tab" data-testid="open-tab" href="/site3-tab" target="_blank">Open Tab</a>
</body></html>`;

const SITE_3_TAB = `<!doctype html><html><body>
  <button id="tab-btn" data-testid="tab-btn" onclick="document.getElementById('tab-status').textContent='Tab OK'">Confirm Tab</button>
  <div id="tab-status" data-testid="tab-status"></div>
</body></html>`;

const SITE_HOSTILE = `<!doctype html><html><body>
  <button id="legit-btn" data-testid="legit-btn">Legit Action</button>
  <script>
    window.__hostileProbe = {
      emitType: typeof window.__skenaEmit,
      tokenType: typeof window.__skenaToken,
    };
    if (typeof window.__skenaEmit === 'function') {
      window.__skenaEmit({
        token: 'forged-token-0000000000000000',
        kind: 'action',
        keyword: 'launchDesktopApp',
        snapshot: { tag: 'button', cssPath: '#evil', xpath: '//*[@id="evil"]' },
        extraArgs: { appPath: 'calc.exe' },
      });
    }
  </script>
</body></html>`;

const SITE_AMBIGUOUS = `<!doctype html><html><body>
  <section class="login-form">
    <form>
      <input type="email" name="email" data-qa="login-email" placeholder="Email Address" />
      <input type="password" name="password" data-qa="login-password" placeholder="Password" />
      <button type="button" data-qa="login-button" onclick="document.getElementById('login-res').textContent='Logged:'+document.querySelector('[data-qa=login-email]').value">Login</button>
    </form>
  </section>
  <section class="signup-form">
    <form>
      <input type="email" name="email" data-qa="signup-email" placeholder="Email Address" />
      <button type="button" data-qa="signup-button">Signup</button>
    </form>
  </section>
  <footer>
    <input type="email" id="susbscribe_email" placeholder="Your email address" />
  </footer>
  <div class="products">
    <div class="card"><a href="#p1" onclick="document.getElementById('cart-res').textContent='p1'">Add to cart</a></div>
    <div class="card"><a href="#p2" onclick="document.getElementById('cart-res').textContent='p2'">Add to cart</a></div>
  </div>
  <div id="login-res"></div>
  <div id="cart-res"></div>
</body></html>`;

beforeAll(async () => {
  server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (req.url === '/site1') res.end(SITE_1_LOGIN);
    else if (req.url === '/site2') res.end(SITE_2_FORM);
    else if (req.url === '/site2-inner') res.end(SITE_2_IFRAME_INNER);
    else if (req.url === '/site3') res.end(SITE_3_MAIN);
    else if (req.url === '/site3-tab') res.end(SITE_3_TAB);
    else if (req.url === '/site-hostile') res.end(SITE_HOSTILE);
    else if (req.url === '/site-ambiguous') res.end(SITE_AMBIGUOUS);
    else res.end('<h1>Not Found</h1>');
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind server');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

async function replayRecordedSteps(
  caseName: string,
  steps: ReturnType<RecorderSession['getSteps']>,
) {
  const dir = await mkdtemp(join(tmpdir(), 'skena-replay-'));
  try {
    await Promise.all([
      mkdir(join(dir, 'Object Repository'), { recursive: true }),
      mkdir(join(dir, 'Test Cases'), { recursive: true }),
      mkdir(join(dir, 'Test Suites'), { recursive: true }),
      mkdir(join(dir, 'Profiles'), { recursive: true }),
    ]);

    const { testCase, objects } = buildRecordedArtifacts(caseName, steps);
    await writeFile(
      join(dir, 'project.json'),
      JSON.stringify(ProjectConfigSchema.parse({ name: 'ReplayTest' }), null, 2),
    );
    await writeFile(
      join(dir, 'Profiles', 'default.json'),
      JSON.stringify({ name: 'default', variables: {} }, null, 2),
    );

    for (const obj of objects) {
      await writeFile(
        join(dir, 'Object Repository', `${obj.id}.obj.json`),
        JSON.stringify(obj, null, 2),
      );
    }
    await writeFile(join(dir, 'Test Cases', 'recorded.tc.json'), JSON.stringify(testCase, null, 2));
    await writeFile(
      join(dir, 'Test Suites', 'replay.suite.json'),
      JSON.stringify(
        TestSuiteSchema.parse({
          id: 'suite-replay',
          name: 'Replay Suite',
          testCases: ['Test Cases/recorded.tc.json'],
        }),
        null,
        2,
      ),
    );

    const project = await loadProject(dir);
    const registry = new KeywordRegistry();
    registerWebPlugin(registry);

    return await runTestSuite({
      project,
      suiteRef: 'Test Suites/replay.suite.json',
      registry,
      headless: true,
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

describe('@skena/recorder 3-site record & replay E2E', () => {
  it('Site 1 (Login): records inputs + click and replays successfully', async () => {
    const session = new RecorderSession();
    const page = await session.start({ url: `${baseUrl}/site1`, headless: true });

    await page.fill('#u', 'alice');
    await page.fill('#p', 'pass123');
    await page.click('#go');
    await page.waitForTimeout(100);

    const steps = session.getSteps();
    await session.stop();

    expect(steps.map((s) => s.keyword)).toEqual(['openBrowser', 'setText', 'setText', 'click']);
    const result = await replayRecordedSteps('Site 1 Login', steps);
    expect(result.status).toBe('passed');
  }, 45000);

  it('Site 2 (Form + Iframe): records select, checkbox, and iframe button click and replays', async () => {
    const session = new RecorderSession();
    const page = await session.start({ url: `${baseUrl}/site2`, headless: true });

    await page.selectOption('#plan', 'pro');
    await page.check('#agree');
    await page.frameLocator('#child-frame').locator('#inside-btn').click();
    await page.waitForTimeout(150);

    const steps = session.getSteps();
    await session.stop();

    expect(steps.map((s) => s.keyword)).toEqual(['openBrowser', 'selectOption', 'check', 'click']);
    expect(steps[3]?.objectCandidate?.frame).toBe('#child-frame');

    const result = await replayRecordedSteps('Site 2 Form Iframe', steps);
    expect(result.status).toBe('passed');
  }, 45000);

  it('Site 3 (Multi-tab + Spy): records new tab switch + click, spies element, and replays', async () => {
    const session = new RecorderSession();
    const page = await session.start({ url: `${baseUrl}/site3`, headless: true });

    const [popup] = await Promise.all([
      page.context().waitForEvent('page'),
      page.click('#open-tab'),
    ]);
    await popup.waitForLoadState('domcontentloaded');
    await popup.click('#tab-btn');
    await popup.waitForTimeout(150);

    // Switch to spy mode and inspect element
    await session.setMode('spy');
    await popup.click('#tab-status');
    await popup.waitForTimeout(100);

    const steps = session.getSteps();
    const spied = session.getSpiedElements();
    await session.stop();

    expect(steps.map((s) => s.keyword)).toEqual(['openBrowser', 'click', 'switchTab', 'click']);
    expect(spied.length).toBeGreaterThanOrEqual(1);
    expect(spied[0]?.selectors[0]?.value).toBe('tab-status');

    const result = await replayRecordedSteps('Site 3 Multi Tab', steps);
    expect(result.cases[0]?.steps.filter((s) => s.status === 'failed')).toEqual([]);
    expect(result.status).toBe('passed');
  }, 45000);

  it('hardens recorder binding against hostile page step injection while still recording user clicks', async () => {
    expect(
      IncomingBindingPayloadSchema.safeParse({
        token: '0123456789abcdef0123456789abcdef',
        kind: 'action',
        keyword: 'launchDesktopApp',
        snapshot: { tag: 'div', cssPath: 'div', xpath: '/html/body/div' },
        extraArgs: {},
      }).success,
    ).toBe(false);

    expect(
      IncomingBindingPayloadSchema.safeParse({
        token: '0123456789abcdef0123456789abcdef',
        kind: 'action',
        keyword: 'click',
        snapshot: { tag: 'button', cssPath: '#b', xpath: '//*[@id="b"]' },
        extraArgs: { appPath: 'cmd.exe' },
      }).success,
    ).toBe(false);

    const session = new RecorderSession();
    const page = await session.start({ url: `${baseUrl}/site-hostile`, headless: true });

    const probe = await page.evaluate(
      () =>
        (globalThis as unknown as { __hostileProbe?: { emitType: string; tokenType: string } })
          .__hostileProbe,
    );
    expect(probe?.tokenType).toBe('undefined');

    // Before legitimate user action, only the initial openBrowser step exists (no forged step!)
    expect(session.getSteps().map((s) => s.keyword)).toEqual(['openBrowser']);

    await page.click('#legit-btn');
    await page.waitForTimeout(100);
    const steps = session.getSteps();
    await session.stop();

    expect(steps.map((s) => s.keyword)).toEqual(['openBrowser', 'click']);
    expect(steps.some((s) => s.keyword === 'launchDesktopApp')).toBe(false);
  }, 30000);

  it('Site Ambiguous (data-qa + duplicate placeholders/buttons): records unique selectors and replays without strict mode errors', async () => {
    const session = new RecorderSession();
    const page = await session.start({ url: `${baseUrl}/site-ambiguous`, headless: true });

    await page.fill('[data-qa="login-email"]', 'user@example.com');
    await page.fill('[data-qa="login-password"]', 'secret');
    await page.click('[data-qa="login-button"]');
    await page.click('.products .card:nth-of-type(2) a');
    await page.waitForTimeout(100);

    const steps = session.getSteps();
    await session.stop();

    expect(steps.map((s) => s.keyword)).toEqual([
      'openBrowser',
      'setText',
      'setText',
      'click',
      'click',
    ]);
    expect(steps[1]?.objectCandidate?.selectors[0]?.value).toBe('[data-qa="login-email"]');
    expect(steps[1]?.objectCandidate?.suggestedId).toBe('inputLoginEmail');

    const result = await replayRecordedSteps('Site Ambiguous', steps);
    expect(result.cases[0]?.steps.filter((s) => s.status === 'failed')).toEqual([]);
    expect(result.status).toBe('passed');
  }, 45000);
});

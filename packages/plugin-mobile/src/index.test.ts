import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KeywordRegistry, loadProject, runTestSuite } from '@skena/core';
import { ProjectConfigSchema, TestSuiteSchema } from '@skena/schema';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AppiumClient,
  parseAdbDevicesOutput,
  parseMobilePageSource,
  parseSimctlDevicesJson,
  registerMobilePlugin,
} from './index.js';

let lastSessionCaps: Record<string, unknown> = {};

let server: Server;
let serverUrl: string;
let lastTypedText = '';

const SAMPLE_ANDROID_XML = `<?xml version="1.0" encoding="UTF-8"?>
<hierarchy rotation="0">
  <android.widget.FrameLayout bounds="[0,0][1080,1920]">
    <android.widget.EditText resource-id="com.demo:id/username" content-desc="Username Field" text="" bounds="[50,200][950,320]" />
    <android.widget.Button resource-id="com.demo:id/login_btn" content-desc="Sign In" text="Sign In" bounds="[50,400][950,520]" />
  </android.widget.FrameLayout>
</hierarchy>`;

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString('utf-8');
    });
    req.on('end', () => {
      const url = req.url ?? '/';
      res.writeHead(200, { 'Content-Type': 'application/json' });

      if (req.method === 'GET' && url === '/status') {
        res.end(JSON.stringify({ value: { ready: true, message: 'Mock Appium ready' } }));
      } else if (req.method === 'POST' && url === '/session') {
        const parsed = JSON.parse(body || '{}') as {
          capabilities?: { alwaysMatch?: Record<string, unknown> };
        };
        lastSessionCaps = parsed.capabilities?.alwaysMatch ?? {};
        res.end(JSON.stringify({ value: { sessionId: 'mock-session-1' } }));
      } else if (req.method === 'POST' && url.endsWith('/element')) {
        res.end(
          JSON.stringify({
            value: { 'element-6066-11e4-a52e-4f735466cecf': 'el-101' },
          }),
        );
      } else if (req.method === 'POST' && url.endsWith('/value')) {
        const parsed = JSON.parse(body || '{}') as { text?: string };
        lastTypedText = parsed.text ?? '';
        res.end(JSON.stringify({ value: null }));
      } else if (req.method === 'GET' && url.endsWith('/text')) {
        res.end(JSON.stringify({ value: `Hello ${lastTypedText}` }));
      } else if (req.method === 'GET' && url.endsWith('/displayed')) {
        res.end(JSON.stringify({ value: true }));
      } else if (req.method === 'GET' && url.endsWith('/source')) {
        res.end(JSON.stringify({ value: SAMPLE_ANDROID_XML }));
      } else if (req.method === 'GET' && url.endsWith('/screenshot')) {
        res.end(JSON.stringify({ value: Buffer.from('fake-png').toString('base64') }));
      } else {
        res.end(JSON.stringify({ value: null }));
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Bind failed');
  serverUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

describe('@skena/plugin-mobile', () => {
  it('parses adb devices -l output into Android physical and emulator entries', () => {
    const out = [
      'List of devices attached',
      'emulator-5554          device product:sdk_gphone64 model:Pixel_7 transport_id:1',
      'R58N123ABC             device model:SM_G991B transport_id:2',
    ].join('\n');
    const devices = parseAdbDevicesOutput(out);
    expect(devices).toHaveLength(2);
    expect(devices[0]?.isEmulator).toBe(true);
    expect(devices[0]?.model).toBe('Pixel_7');
    expect(devices[1]?.isEmulator).toBe(false);
  });

  it('parses Appium XML hierarchy into scored mobile UI elements', () => {
    const elements = parseMobilePageSource(SAMPLE_ANDROID_XML);
    expect(elements).toHaveLength(2);
    expect(elements[0]?.selectors[0]).toEqual({
      type: 'label',
      value: 'Username Field',
      score: 0.98,
    });
    expect(elements[1]?.resourceId).toBe('com.demo:id/login_btn');
  });

  it('runs a full mobile test suite against Appium W3C server', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-mobile-'));
    try {
      await Promise.all([
        mkdir(join(dir, 'Profiles'), { recursive: true }),
        mkdir(join(dir, 'Object Repository'), { recursive: true }),
        mkdir(join(dir, 'Test Cases'), { recursive: true }),
        mkdir(join(dir, 'Test Suites'), { recursive: true }),
      ]);

      await writeFile(
        join(dir, 'project.json'),
        JSON.stringify(ProjectConfigSchema.parse({ name: 'Mobile Demo' })),
      );
      await writeFile(
        join(dir, 'Profiles', 'default.json'),
        JSON.stringify({ name: 'default', variables: { appiumUrl: serverUrl } }),
      );
      await writeFile(
        join(dir, 'Object Repository', 'mobUsername.obj.json'),
        JSON.stringify({
          id: 'mobUsername',
          name: 'Mobile Username',
          selectors: [{ type: 'label', value: 'Username Field', score: 0.98 }],
          frame: null,
        }),
      );
      await writeFile(
        join(dir, 'Test Cases', 'mobile-login.tc.json'),
        JSON.stringify({
          id: 'tc-mobile-login',
          name: 'Mobile Login',
          steps: [
            {
              id: 's1',
              keyword: 'startApplication',
              args: {
                serverUrl: '${appiumUrl}',
                platformName: 'Android',
                deviceName: 'emulator-5554',
              },
            },
            { id: 's2', keyword: 'mobileSetText', args: { objectId: 'mobUsername', text: 'Budi' } },
            { id: 's3', keyword: 'tap', args: { using: 'accessibility id', value: 'Sign In' } },
            {
              id: 's4',
              keyword: 'swipe',
              args: { startX: 500, startY: 1200, endX: 500, endY: 400 },
            },
            {
              id: 's5',
              keyword: 'mobileVerifyText',
              args: { objectId: 'mobUsername', expected: 'Hello Budi' },
            },
            { id: 's6', keyword: 'mobileTakeScreenshot', args: { fileName: 'mob.png' } },
            { id: 's7', keyword: 'closeApplication', args: {} },
          ],
        }),
      );
      await writeFile(
        join(dir, 'Test Suites', 'mobile.suite.json'),
        JSON.stringify(
          TestSuiteSchema.parse({
            id: 'suite-mobile',
            name: 'Mobile Suite',
            testCases: ['Test Cases/mobile-login.tc.json'],
          }),
        ),
      );

      const project = await loadProject(dir);
      const registry = new KeywordRegistry();
      registerMobilePlugin(registry);

      const result = await runTestSuite({
        project,
        suiteRef: 'Test Suites/mobile.suite.json',
        registry,
      });

      expect(result.status).toBe('passed');
      expect(result.cases[0]?.steps).toHaveLength(7);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('supports iOS XCUITest capabilities, simctl simulator discovery, and iOS XML inspection', async () => {
    const simJson = JSON.stringify({
      devices: {
        'com.apple.CoreSimulator.SimRuntime.iOS-17-5': [
          { udid: 'IOS-SIM-001', name: 'iPhone 15 Pro', state: 'Booted', isAvailable: true },
          { udid: 'IOS-SIM-002', name: 'Old iPhone', state: 'Shutdown', isAvailable: false },
        ],
      },
    });
    const sims = parseSimctlDevicesJson(simJson);
    expect(sims).toHaveLength(1);
    expect(sims[0]).toMatchObject({
      id: 'IOS-SIM-001',
      platform: 'iOS',
      state: 'booted',
      model: 'iPhone 15 Pro',
      isEmulator: true,
    });

    const iosXml = `<?xml version="1.0" encoding="UTF-8"?>
      <AppiumAUT>
        <XCUIElementTypeApplication name="DemoApp" label="DemoApp" x="0" y="0" width="390" height="844">
          <XCUIElementTypeTextField name="emailField" label="Email" value="" x="20" y="100" width="350" height="44" />
          <XCUIElementTypeButton name="submitBtn" label="Continue" x="20" y="180" width="350" height="48" />
        </XCUIElementTypeApplication>
      </AppiumAUT>`;
    const iosEls = parseMobilePageSource(iosXml);
    expect(
      iosEls.some((e) => e.tag === 'XCUIElementTypeButton' && e.contentDesc === 'submitBtn'),
    ).toBe(true);
    expect(iosEls.find((e) => e.contentDesc === 'submitBtn')?.bounds).toBe('[20,180][370,228]');

    const client = new AppiumClient(serverUrl);
    await client.createSession({
      platformName: 'iOS',
      deviceName: 'iPhone 15 Pro',
      bundleId: 'com.skena.demo',
      platformVersion: '17.5',
      udid: 'IOS-SIM-001',
    });
    expect(lastSessionCaps['appium:automationName']).toBe('XCUITest');
    expect(lastSessionCaps['appium:bundleId']).toBe('com.skena.demo');
    expect(lastSessionCaps['appium:platformVersion']).toBe('17.5');
    expect(lastSessionCaps['appium:udid']).toBe('IOS-SIM-001');
    await client.deleteSession();
  });
});

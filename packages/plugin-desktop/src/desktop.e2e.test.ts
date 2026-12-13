import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KeywordRegistry, loadProject, runTestSuite } from '@skena/core';
import { ProjectConfigSchema, TestSuiteSchema } from '@skena/schema';
import { describe, expect, it } from 'vitest';
import { DesktopSidecarClient, registerDesktopPlugin } from './index.js';

const isWindows = process.platform === 'win32';

describe.skipIf(!isWindows)('@skena/plugin-desktop real Windows UIA E2E', () => {
  it('launches real Windows Calculator, clicks 7 + 5 = and verifies result 12', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-calc-'));
    try {
      await Promise.all([
        mkdir(join(dir, 'Profiles'), { recursive: true }),
        mkdir(join(dir, 'Test Cases'), { recursive: true }),
        mkdir(join(dir, 'Test Suites'), { recursive: true }),
      ]);

      await writeFile(
        join(dir, 'project.json'),
        JSON.stringify(ProjectConfigSchema.parse({ name: 'Windows Calc Demo' })),
      );
      await writeFile(
        join(dir, 'Profiles', 'default.json'),
        JSON.stringify({ name: 'default', variables: {} }),
      );
      await writeFile(
        join(dir, 'Test Cases', 'calc.tc.json'),
        JSON.stringify({
          id: 'tc-calc',
          name: 'Calculator 7 + 5',
          steps: [
            {
              id: 's1',
              keyword: 'launchWindowsApp',
              args: { appPath: 'calc.exe', windowTitleContains: 'Calculator' },
            },
            {
              id: 's2',
              keyword: 'desktopClick',
              args: { automationId: 'clearButton' },
              continueOnFailure: true,
            },
            { id: 's3', keyword: 'desktopClick', args: { automationId: 'num7Button' } },
            { id: 's4', keyword: 'desktopClick', args: { automationId: 'plusButton' } },
            { id: 's5', keyword: 'desktopClick', args: { automationId: 'num5Button' } },
            { id: 's6', keyword: 'desktopClick', args: { automationId: 'equalButton' } },
            {
              id: 's7',
              keyword: 'desktopVerifyText',
              args: { automationId: 'CalculatorResults', expected: '12', exact: false },
            },
            { id: 's8', keyword: 'closeWindowsApp', args: {} },
          ],
        }),
      );
      await writeFile(
        join(dir, 'Test Suites', 'calc.suite.json'),
        JSON.stringify(
          TestSuiteSchema.parse({
            id: 'suite-calc',
            name: 'Calculator Suite',
            testCases: ['Test Cases/calc.tc.json'],
          }),
        ),
      );

      const project = await loadProject(dir);
      const registry = new KeywordRegistry();
      registerDesktopPlugin(registry);

      const result = await runTestSuite({
        project,
        suiteRef: 'Test Suites/calc.suite.json',
        registry,
      });

      const failedSteps = result.cases[0]?.steps.filter(
        (s) => s.status === 'failed' && s.stepId !== 's2',
      );
      expect(failedSteps).toEqual([]);
      expect(result.cases[0]?.steps.find((s) => s.stepId === 's7')?.status).toBe('passed');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 45000);

  it('launches real Windows Notepad, inspects UIA tree, types text, and verifies text', async () => {
    const client = new DesktopSidecarClient();
    client.start();
    try {
      const win = await client.send<{ name: string; pid: number }>('launch', {
        appPath: 'notepad.exe',
        windowTitleContains: 'Notepad',
        timeoutMs: 10000,
      });
      expect(win.name.toLowerCase()).toContain('notepad');

      const tree = await client.send<Array<{ controlType: string; name: string }>>('inspect', {
        maxNodes: 150,
      });
      expect(tree.length).toBeGreaterThan(2);

      const editControlType = tree.some((n) => n.controlType === 'Document')
        ? 'Document'
        : 'Document';

      await client.send('setText', {
        controlType: editControlType,
        text: 'Hello Skena UIA',
      });

      const readRes = await client.send<{ text: string }>('getText', {
        controlType: editControlType,
      });
      expect(readRes.text).toContain('Hello Skena UIA');
    } finally {
      await client.stop();
    }
  }, 45000);
});

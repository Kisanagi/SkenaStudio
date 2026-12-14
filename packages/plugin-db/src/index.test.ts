import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KeywordRegistry, runSingleTestCase, type LoadedProject } from '@skena/core';
import { TestCaseSchema } from '@skena/schema';
import { afterEach, describe, expect, it } from 'vitest';
import { registerDbPlugin } from './index.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('@skena/plugin-db', () => {
  it('connects to SQLite, runs parameterized queries, verifies row count & cell values, and persists file', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'skena-db-test-'));
    tempDirs.push(rootDir);

    const registry = new KeywordRegistry();
    registerDbPlugin(registry);

    const tc = TestCaseSchema.parse({
      id: 'tc-db',
      name: 'SQLite CRUD Verification',
      steps: [
        { id: 's1', keyword: 'dbConnect', args: { engine: 'sqlite', filePath: 'test.sqlite' } },
        {
          id: 's2',
          keyword: 'dbQuery',
          args: { sql: 'CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT)' },
        },
        {
          id: 's3',
          keyword: 'dbQuery',
          args: { sql: 'INSERT INTO users (name, role) VALUES (?, ?)', params: ['Alice', 'admin'] },
        },
        {
          id: 's4',
          keyword: 'dbQuery',
          args: { sql: 'INSERT INTO users (name, role) VALUES (?, ?)', params: ['Bob', 'qa'] },
        },
        {
          id: 's5',
          keyword: 'dbQuery',
          args: { sql: 'SELECT name, role FROM users ORDER BY id ASC', saveAs: 'allUsers' },
        },
        { id: 's6', keyword: 'dbVerifyRowCount', args: { expected: 2, operator: '==' } },
        {
          id: 's7',
          keyword: 'dbVerifyCellValue',
          args: { rowIndex: 0, column: 'name', expected: 'Alice' },
        },
        {
          id: 's8',
          keyword: 'dbVerifyCellValue',
          args: { rowIndex: 1, column: 'role', expected: 'qa' },
        },
        { id: 's9', keyword: 'dbDisconnect', args: {} },
      ],
    });

    const project: LoadedProject = {
      rootDir,
      config: {
        schemaVersion: 1,
        name: 'DB Test',
        defaultBrowser: 'chromium',
        defaultProfile: 'default',
        timeoutMs: 10000,
        retryCount: 0,
      },
      profiles: new Map([['default', { name: 'default', variables: {} }]]),
      objects: new Map(),
      apiRequests: new Map(),
      checkpoints: new Map(),
      testCases: new Map([['Test Cases/db.tc.json', tc]]),
      testSuites: new Map(),
    };

    const res = await runSingleTestCase({ project, caseRef: 'Test Cases/db.tc.json', registry });
    expect(res.status).toBe('passed');
    expect(res.cases[0]?.steps.every((s) => s.status === 'passed')).toBe(true);
  });

  it('rejects SQLite filePath escaping outside projectDir', async () => {
    const rootDir = await mkdtemp(join(tmpdir(), 'skena-db-sec-'));
    tempDirs.push(rootDir);

    const registry = new KeywordRegistry();
    registerDbPlugin(registry);

    for (const unsafePath of ['../escape.sqlite', join(tmpdir(), 'external-secret.sqlite')]) {
      const tc = TestCaseSchema.parse({
        id: 'tc-db-escape',
        name: 'SQLite Path Traversal Guard',
        steps: [
          { id: 's1', keyword: 'dbConnect', args: { engine: 'sqlite', filePath: unsafePath } },
        ],
      });

      const project: LoadedProject = {
        rootDir,
        config: {
          schemaVersion: 1,
          name: 'DB Security Test',
          defaultBrowser: 'chromium',
          defaultProfile: 'default',
          timeoutMs: 5000,
          retryCount: 0,
        },
        profiles: new Map([['default', { name: 'default', variables: {} }]]),
        objects: new Map(),
        apiRequests: new Map(),
        checkpoints: new Map(),
        testCases: new Map([['Test Cases/escape.tc.json', tc]]),
        testSuites: new Map(),
      };

      const res = await runSingleTestCase({
        project,
        caseRef: 'Test Cases/escape.tc.json',
        registry,
      });
      expect(res.status).toBe('failed');
      expect(res.cases[0]?.steps[0]?.error).toMatch(/escapes project directory/i);
    }
  });
});

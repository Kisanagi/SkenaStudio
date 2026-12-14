import { readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { TestCase } from '@skena/schema';
import type { LogLevel } from './events.js';
import { importTypeScriptFile } from './ts-loader.js';
import type { CaseRunResult, SuiteRunResult } from './types.js';

export interface SuiteListenerContext {
  projectDir: string;
  suiteId: string;
  suiteName: string;
  browser: string;
  profile: string;
  variables: Record<string, unknown>;
  log: (level: LogLevel, message: string) => void;
  result?: SuiteRunResult;
}

export interface CaseListenerContext {
  projectDir: string;
  suiteId: string;
  suiteName: string;
  testCase: TestCase;
  variables: Record<string, unknown>;
  log: (level: LogLevel, message: string) => void;
  result?: CaseRunResult;
}

export interface TestListener {
  name: string;
  beforeSuite?: (ctx: SuiteListenerContext) => Promise<void> | void;
  afterSuite?: (ctx: SuiteListenerContext) => Promise<void> | void;
  beforeTestCase?: (ctx: CaseListenerContext) => Promise<void> | void;
  afterTestCase?: (ctx: CaseListenerContext) => Promise<void> | void;
}

async function collectListenerFiles(listenersDir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(listenersDir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }

  const files: string[] = [];
  for (const entry of entries) {
    const full = join(listenersDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectListenerFiles(full)));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith('.ts') || entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) &&
      !entry.name.endsWith('.d.ts') &&
      !entry.name.endsWith('.test.ts')
    ) {
      files.push(full);
    }
  }
  return files.sort();
}

function extractListener(
  source: Record<string, unknown>,
  fallbackName: string,
): TestListener | null {
  const candidate =
    source.default && typeof source.default === 'object'
      ? (source.default as Record<string, unknown>)
      : source;

  const beforeSuite =
    typeof candidate.beforeSuite === 'function'
      ? (candidate.beforeSuite as TestListener['beforeSuite'])
      : undefined;
  const afterSuite =
    typeof candidate.afterSuite === 'function'
      ? (candidate.afterSuite as TestListener['afterSuite'])
      : undefined;
  const beforeTestCase =
    typeof candidate.beforeTestCase === 'function'
      ? (candidate.beforeTestCase as TestListener['beforeTestCase'])
      : undefined;
  const afterTestCase =
    typeof candidate.afterTestCase === 'function'
      ? (candidate.afterTestCase as TestListener['afterTestCase'])
      : undefined;

  if (!beforeSuite && !afterSuite && !beforeTestCase && !afterTestCase) {
    return null;
  }

  return {
    name: typeof candidate.name === 'string' && candidate.name ? candidate.name : fallbackName,
    beforeSuite,
    afterSuite,
    beforeTestCase,
    afterTestCase,
  };
}

export async function loadProjectListeners(projectDir: string): Promise<TestListener[]> {
  const listenersDir = join(projectDir, 'Listeners');
  const files = await collectListenerFiles(listenersDir);
  const listeners: TestListener[] = [];

  for (const filePath of files) {
    const mod = await importTypeScriptFile(filePath);
    const listener = extractListener(mod, basename(filePath));
    if (listener) {
      listeners.push(listener);
    }
  }

  return listeners;
}

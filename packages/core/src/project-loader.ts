import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import {
  ApiRequestSchema,
  CheckpointSchema,
  ProfileSchema,
  ProjectConfigSchema,
  TestCaseSchema,
  TestObjectSchema,
  TestSuiteCollectionSchema,
  TestSuiteSchema,
  type ApiRequest,
  type Checkpoint,
  type Profile,
  type TestCase,
  type TestObject,
  type TestSuite,
  type TestSuiteCollection,
} from '@skena/schema';
import type { LoadedProject } from './types.js';

async function collectFiles(dir: string, suffix: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw err;
  }

  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(fullPath, suffix)));
    } else if (entry.isFile() && entry.name.endsWith(suffix)) {
      files.push(fullPath);
    }
  }
  return files.sort();
}

async function readJsonFile(filePath: string): Promise<unknown> {
  const raw = await readFile(filePath, 'utf-8');
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `Invalid JSON in ${filePath}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

function normalizeRelPath(rootDir: string, fullPath: string): string {
  return relative(rootDir, fullPath).replace(/\\/g, '/');
}

export async function loadProject(rootDir: string): Promise<LoadedProject> {
  const configPath = join(rootDir, 'project.json');
  const config = ProjectConfigSchema.parse(await readJsonFile(configPath));

  const profiles = new Map<string, Profile>();
  for (const file of await collectFiles(join(rootDir, 'Profiles'), '.json')) {
    const profile = ProfileSchema.parse(await readJsonFile(file));
    profiles.set(profile.name, profile);
  }
  if (!profiles.has(config.defaultProfile)) {
    profiles.set(config.defaultProfile, { name: config.defaultProfile, variables: {} });
  }

  const objects = new Map<string, TestObject>();
  for (const file of await collectFiles(join(rootDir, 'Object Repository'), '.obj.json')) {
    const obj = TestObjectSchema.parse(await readJsonFile(file));
    objects.set(obj.id, obj);
  }

  const apiRequests = new Map<string, ApiRequest>();
  for (const file of await collectFiles(join(rootDir, 'API Requests'), '.api.json')) {
    const req = ApiRequestSchema.parse(await readJsonFile(file));
    const relPath = normalizeRelPath(rootDir, file);
    apiRequests.set(req.id, req);
    apiRequests.set(relPath, req);
  }

  const checkpoints = new Map<string, Checkpoint>();
  for (const file of await collectFiles(join(rootDir, 'Checkpoints'), '.checkpoint.json')) {
    const cp = CheckpointSchema.parse(await readJsonFile(file));
    const relPath = normalizeRelPath(rootDir, file);
    checkpoints.set(cp.id, cp);
    checkpoints.set(relPath, cp);
  }

  const testCases = new Map<string, TestCase>();
  for (const file of await collectFiles(join(rootDir, 'Test Cases'), '.tc.json')) {
    const tc = TestCaseSchema.parse(await readJsonFile(file));
    const relPath = normalizeRelPath(rootDir, file);
    testCases.set(relPath, tc);
    testCases.set(tc.id, tc);
  }

  const testSuites = new Map<string, TestSuite>();
  for (const file of await collectFiles(join(rootDir, 'Test Suites'), '.suite.json')) {
    const suite = TestSuiteSchema.parse(await readJsonFile(file));
    const relPath = normalizeRelPath(rootDir, file);
    testSuites.set(relPath, suite);
    testSuites.set(suite.id, suite);
  }

  const testSuiteCollections = new Map<string, TestSuiteCollection>();
  for (const file of await collectFiles(join(rootDir, 'Test Suites'), '.collection.json')) {
    const col = TestSuiteCollectionSchema.parse(await readJsonFile(file));
    const relPath = normalizeRelPath(rootDir, file);
    testSuiteCollections.set(relPath, col);
    testSuiteCollections.set(col.id, col);
  }

  return {
    rootDir,
    config,
    profiles,
    objects,
    apiRequests,
    checkpoints,
    testCases,
    testSuites,
    testSuiteCollections,
  };
}

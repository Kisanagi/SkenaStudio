import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve } from 'node:path';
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
import type { LoadedProject, ProjectLoadError } from './types.js';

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

export async function initProject(projectDir: string, name?: string): Promise<string> {
  const root = resolve(projectDir);
  const projectName = name?.trim() || basename(root);
  await Promise.all([
    mkdir(join(root, 'Test Cases'), { recursive: true }),
    mkdir(join(root, 'Object Repository'), { recursive: true }),
    mkdir(join(root, 'Test Suites'), { recursive: true }),
    mkdir(join(root, 'Profiles'), { recursive: true }),
    mkdir(join(root, 'Keywords'), { recursive: true }),
    mkdir(join(root, 'Listeners'), { recursive: true }),
  ]);

  const config = ProjectConfigSchema.parse({ name: projectName });
  await writeFile(join(root, 'project.json'), `${JSON.stringify(config, null, 2)}\n`, 'utf-8');
  await writeFile(
    join(root, 'Profiles', 'default.json'),
    `${JSON.stringify({ name: 'default', variables: { baseUrl: 'http://127.0.0.1:4173' } }, null, 2)}\n`,
    'utf-8',
  );
  return root;
}

export async function loadProject(rootDir: string): Promise<LoadedProject> {
  const configPath = join(rootDir, 'project.json');
  const config = ProjectConfigSchema.parse(await readJsonFile(configPath));
  const loadErrors: ProjectLoadError[] = [];

  const recordLoadError = (file: string, err: unknown) => {
    loadErrors.push({
      file: normalizeRelPath(rootDir, file),
      message: err instanceof Error ? err.message : String(err),
    });
  };

  const profiles = new Map<string, Profile>();
  for (const file of await collectFiles(join(rootDir, 'Profiles'), '.json')) {
    try {
      const profile = ProfileSchema.parse(await readJsonFile(file));
      profiles.set(profile.name, profile);
    } catch (err) {
      recordLoadError(file, err);
    }
  }
  if (!profiles.has(config.defaultProfile)) {
    profiles.set(config.defaultProfile, { name: config.defaultProfile, variables: {} });
  }

  const objects = new Map<string, TestObject>();
  for (const file of await collectFiles(join(rootDir, 'Object Repository'), '.obj.json')) {
    try {
      const obj = TestObjectSchema.parse(await readJsonFile(file));
      objects.set(obj.id, obj);
    } catch (err) {
      recordLoadError(file, err);
    }
  }

  const apiRequests = new Map<string, ApiRequest>();
  for (const file of await collectFiles(join(rootDir, 'API Requests'), '.api.json')) {
    try {
      const req = ApiRequestSchema.parse(await readJsonFile(file));
      const relPath = normalizeRelPath(rootDir, file);
      apiRequests.set(req.id, req);
      apiRequests.set(relPath, req);
    } catch (err) {
      recordLoadError(file, err);
    }
  }

  const checkpoints = new Map<string, Checkpoint>();
  for (const file of await collectFiles(join(rootDir, 'Checkpoints'), '.checkpoint.json')) {
    try {
      const cp = CheckpointSchema.parse(await readJsonFile(file));
      const relPath = normalizeRelPath(rootDir, file);
      checkpoints.set(cp.id, cp);
      checkpoints.set(relPath, cp);
    } catch (err) {
      recordLoadError(file, err);
    }
  }

  const testCases = new Map<string, TestCase>();
  for (const file of await collectFiles(join(rootDir, 'Test Cases'), '.tc.json')) {
    try {
      const tc = TestCaseSchema.parse(await readJsonFile(file));
      const relPath = normalizeRelPath(rootDir, file);
      testCases.set(relPath, tc);
      testCases.set(tc.id, tc);
    } catch (err) {
      recordLoadError(file, err);
    }
  }

  const testSuites = new Map<string, TestSuite>();
  for (const file of await collectFiles(join(rootDir, 'Test Suites'), '.suite.json')) {
    try {
      const suite = TestSuiteSchema.parse(await readJsonFile(file));
      const relPath = normalizeRelPath(rootDir, file);
      testSuites.set(relPath, suite);
      testSuites.set(suite.id, suite);
    } catch (err) {
      recordLoadError(file, err);
    }
  }

  const testSuiteCollections = new Map<string, TestSuiteCollection>();
  for (const file of await collectFiles(join(rootDir, 'Test Suites'), '.collection.json')) {
    try {
      const col = TestSuiteCollectionSchema.parse(await readJsonFile(file));
      const relPath = normalizeRelPath(rootDir, file);
      testSuiteCollections.set(relPath, col);
      testSuiteCollections.set(col.id, col);
    } catch (err) {
      recordLoadError(file, err);
    }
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
    ...(loadErrors.length > 0 ? { loadErrors } : {}),
  };
}

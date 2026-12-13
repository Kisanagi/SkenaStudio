import { existsSync, watch, type FSWatcher } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve } from 'node:path';
import { loadProject } from '@skena/core';
import {
  ApiRequestSchema,
  ProfileSchema,
  ProjectConfigSchema,
  TestCaseSchema,
  TestObjectSchema,
  TestSuiteSchema,
  type TestObject,
  type TestStep,
} from '@skena/schema';
import type {
  ApplyHealingRequest,
  CreateItemRequest,
  ProjectSummary,
  ReportEntry,
  SaveRecordingRequest,
  SaveSpiedObjectRequest,
  TreeNode,
} from '../shared/ipc.js';
import { slugify } from '../shared/slug.js';

const WATCH_DEBOUNCE_MS = 300;
const HEALED_SELECTOR_SCORE = 0.99;
const DEMOTED_SELECTOR_CAP = 0.85;

function safeResolve(projectDir: string, relPath: string): string {
  const root = resolve(projectDir);
  const full = resolve(root, relPath);
  if (full !== root && !full.startsWith(`${root}\\`) && !full.startsWith(`${root}/`)) {
    throw new Error('Path traversal is not allowed');
  }
  return full;
}

function detectCategory(relPath: string): TreeNode['category'] {
  const norm = relPath.replace(/\\/g, '/');
  if (norm.startsWith('Test Cases/') || norm === 'Test Cases') return 'testCase';
  if (norm.startsWith('Object Repository/') || norm === 'Object Repository') return 'object';
  if (norm.startsWith('API Requests/') || norm === 'API Requests') return 'api';
  if (norm.startsWith('Test Suites/') || norm === 'Test Suites') return 'suite';
  if (norm.startsWith('Profiles/') || norm === 'Profiles') return 'profile';
  if (norm.startsWith('Reports/') || norm === 'Reports') return 'report';
  return 'other';
}

const IGNORED_DIRS = new Set(['node_modules', '.git', '.turbo', 'Reports']);

async function buildTree(rootDir: string, currentDir: string): Promise<TreeNode[]> {
  let entries;
  try {
    entries = await readdir(currentDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const nodes: TreeNode[] = [];
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = join(currentDir, entry.name);
    const relPath = relative(rootDir, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      const children = await buildTree(rootDir, full);
      nodes.push({
        name: entry.name,
        relPath,
        kind: 'folder',
        category: detectCategory(relPath),
        children,
      });
    } else if (entry.isFile()) {
      nodes.push({
        name: entry.name,
        relPath,
        kind: 'file',
        category: detectCategory(relPath),
      });
    }
  }

  return nodes.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export async function createNewProject(projectDir: string, name: string): Promise<ProjectSummary> {
  const root = resolve(projectDir);
  await Promise.all([
    mkdir(join(root, 'Test Cases'), { recursive: true }),
    mkdir(join(root, 'Object Repository'), { recursive: true }),
    mkdir(join(root, 'Test Suites'), { recursive: true }),
    mkdir(join(root, 'Profiles'), { recursive: true }),
    mkdir(join(root, 'Keywords'), { recursive: true }),
  ]);

  const config = ProjectConfigSchema.parse({ name });
  await writeFile(join(root, 'project.json'), `${JSON.stringify(config, null, 2)}\n`, 'utf-8');
  await writeFile(
    join(root, 'Profiles', 'default.json'),
    `${JSON.stringify({ name: 'default', variables: { baseUrl: 'http://127.0.0.1:4173' } }, null, 2)}\n`,
    'utf-8',
  );

  return openExistingProject(root);
}

export async function openExistingProject(projectDir: string): Promise<ProjectSummary> {
  const root = resolve(projectDir);
  const loaded = await loadProject(root);
  const tree = await buildTree(root, root);

  const testCasePaths = Array.from(loaded.testCases.keys()).filter((k) => k.endsWith('.tc.json'));
  const suitePaths = Array.from(loaded.testSuites.keys()).filter((k) => k.endsWith('.suite.json'));
  const apiRequestIds = Array.from(
    new Set(Array.from(loaded.apiRequests.values()).map((r) => r.id)),
  ).sort();
  const checkpointIds = Array.from(
    new Set(Array.from(loaded.checkpoints.values()).map((c) => c.id)),
  ).sort();
  const profileVariables: Record<string, string[]> = {};
  for (const [name, prof] of loaded.profiles.entries()) {
    profileVariables[name] = Object.keys(prof.variables).sort();
  }

  return {
    rootDir: root,
    config: loaded.config,
    tree,
    profiles: Array.from(loaded.profiles.keys()).sort(),
    profileVariables,
    testSuites: suitePaths.sort(),
    testCases: testCasePaths.sort(),
    objectIds: Array.from(loaded.objects.keys()).sort(),
    apiRequestIds,
    checkpointIds,
  };
}

export async function readProjectFile(projectDir: string, relPath: string): Promise<string> {
  const full = safeResolve(projectDir, relPath);
  return readFile(full, 'utf-8');
}

export async function writeProjectFile(
  projectDir: string,
  relPath: string,
  content: string,
): Promise<void> {
  const full = safeResolve(projectDir, relPath);
  await writeFile(full, content, 'utf-8');
}

export async function readProjectReportHtml(projectDir: string, relPath: string): Promise<string> {
  const norm = relPath.replace(/\\/g, '/');
  if (!norm.startsWith('Reports/') || !norm.endsWith('.html')) {
    throw new Error('Report path must be an HTML file inside Reports/');
  }
  const full = safeResolve(projectDir, norm);
  return readFile(full, 'utf-8');
}

export function resolveProjectReportPath(projectDir: string, relPath: string): string {
  const norm = relPath.replace(/\\/g, '/');
  if (!norm.startsWith('Reports/') || !norm.endsWith('.html')) {
    throw new Error('Report path must be an HTML file inside Reports/');
  }
  return safeResolve(projectDir, norm);
}

const PROTECTED_ROOT_ENTRIES = new Set([
  '',
  '.',
  'project.json',
  'Test Cases',
  'Test Suites',
  'Object Repository',
  'API Requests',
  'Profiles',
  'Keywords',
  'Reports',
  'Test Data',
  'Checkpoints',
]);

export async function deleteProjectFile(projectDir: string, relPath: string): Promise<void> {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (PROTECTED_ROOT_ENTRIES.has(normalized)) {
    throw new Error(`Cannot delete protected project item: ${normalized || '.'}`);
  }

  // Deleting a report HTML entry removes its entire run folder (Reports/<runId>).
  const reportMatch = /^Reports\/([^/]+)(?:\/.*)?$/.exec(normalized);
  const targetRelPath = reportMatch ? `Reports/${reportMatch[1]}` : normalized;
  const full = safeResolve(projectDir, targetRelPath);
  if (full === resolve(projectDir)) {
    throw new Error('Cannot delete project root directory');
  }
  await rm(full, { recursive: true, force: true });
}

async function listTestCaseRelPaths(projectDir: string): Promise<string[]> {
  const root = resolve(projectDir);
  const tcDir = join(root, 'Test Cases');
  try {
    const entries = await readdir(tcDir, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && e.name.endsWith('.tc.json'))
      .map((e) => `Test Cases/${e.name}`)
      .sort();
  } catch {
    return [];
  }
}

export async function createProjectItem(req: CreateItemRequest): Promise<string> {
  const slug = slugify(req.name);
  let relPath: string;
  let payload: unknown;

  switch (req.kind) {
    case 'testCase':
      relPath = `Test Cases/${slug}.tc.json`;
      payload = TestCaseSchema.parse({
        id: `tc-${slug}`,
        name: req.name,
        mode: 'manual',
        steps: [
          {
            id: 'step-1',
            keyword: 'openBrowser',
            args: { url: '${baseUrl}' },
            description: 'Open application',
          },
        ],
      });
      break;
    case 'object':
      relPath = `Object Repository/${slug}.obj.json`;
      payload = TestObjectSchema.parse({
        id: slug,
        name: req.name,
        selectors: [{ type: 'css', value: `#${slug}`, score: 0.9 }],
        frame: null,
      });
      break;
    case 'api':
      relPath = `API Requests/${slug}.api.json`;
      payload = ApiRequestSchema.parse({
        id: slug,
        name: req.name,
        protocol: 'rest',
        method: 'GET',
        url: '${baseUrl}/api/health',
        headers: { Accept: 'application/json' },
        auth: { type: 'none' },
      });
      break;
    case 'suite': {
      relPath = `Test Suites/${slug}.suite.json`;
      const existingCases = await listTestCaseRelPaths(req.projectDir);
      let firstCase = existingCases[0];
      if (!firstCase) {
        firstCase = await createProjectItem({
          projectDir: req.projectDir,
          kind: 'testCase',
          name: 'Default Test Case',
        });
      }
      payload = TestSuiteSchema.parse({
        id: `suite-${slug}`,
        name: req.name,
        testCases: [firstCase],
      });
      break;
    }
    case 'profile':
      relPath = `Profiles/${slug}.json`;
      payload = ProfileSchema.parse({
        name: slug,
        description: req.name,
        variables: { baseUrl: 'http://127.0.0.1:4173' },
      });
      break;
  }

  const full = safeResolve(req.projectDir, relPath);
  await mkdir(join(full, '..'), { recursive: true });
  await writeFile(full, `${JSON.stringify(payload, null, 2)}\n`, 'utf-8');
  return relPath;
}

export async function listProjectReports(projectDir: string): Promise<ReportEntry[]> {
  const reportsDir = join(resolve(projectDir), 'Reports');
  let entries;
  try {
    entries = await readdir(reportsDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const list: ReportEntry[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const htmlPath = join(reportsDir, entry.name, 'report.html');
    if (existsSync(htmlPath)) {
      list.push({
        name: basename(entry.name),
        relPath: `Reports/${entry.name}/report.html`,
        htmlPath,
      });
    }
  }
  return list.sort((a, b) => b.name.localeCompare(a.name));
}

export async function saveRecordedArtifacts(req: SaveRecordingRequest): Promise<string> {
  const root = resolve(req.projectDir);
  const objectsDir = join(root, 'Object Repository');
  const casesDir = join(root, 'Test Cases');
  await Promise.all([mkdir(objectsDir, { recursive: true }), mkdir(casesDir, { recursive: true })]);

  const objectsBySignature = new Map<string, TestObject>();
  const usedIds = new Set<string>();
  const steps: TestStep[] = [];

  for (let i = 0; i < req.steps.length; i++) {
    const rec = req.steps[i]!;
    const args = { ...rec.args };

    if (rec.objectCandidate) {
      const primary = rec.objectCandidate.selectors[0];
      const signature = `${rec.objectCandidate.frame ?? ''}::${primary?.type}:${primary?.value}`;
      let obj = objectsBySignature.get(signature);
      if (!obj) {
        let candidateId = rec.objectCandidate.suggestedId;
        let suffix = 2;
        while (usedIds.has(candidateId)) {
          candidateId = `${rec.objectCandidate.suggestedId}${suffix++}`;
        }
        usedIds.add(candidateId);
        obj = TestObjectSchema.parse({
          id: candidateId,
          name: rec.objectCandidate.name,
          selectors: rec.objectCandidate.selectors,
          frame: rec.objectCandidate.frame,
        });
        objectsBySignature.set(signature, obj);
      }
      args.objectId = obj.id;
    }

    steps.push({
      id: `step-${i + 1}`,
      keyword: rec.keyword,
      args,
      description: rec.description,
      enabled: true,
      continueOnFailure: false,
    });
  }

  for (const obj of objectsBySignature.values()) {
    await writeFile(
      join(objectsDir, `${obj.id}.obj.json`),
      `${JSON.stringify(obj, null, 2)}\n`,
      'utf-8',
    );
  }

  const slug = slugify(req.caseName, 'recorded-case');
  const relPath = `Test Cases/${slug}.tc.json`;
  const testCase = TestCaseSchema.parse({
    id: `tc-${slug}`,
    name: req.caseName.trim(),
    description: 'Generated by Skena Recorder',
    tags: ['recorded'],
    mode: 'manual',
    steps,
  });

  await writeFile(join(root, relPath), `${JSON.stringify(testCase, null, 2)}\n`, 'utf-8');
  return relPath;
}

export async function saveSpiedTestObject(req: SaveSpiedObjectRequest): Promise<string> {
  const root = resolve(req.projectDir);
  const objectsDir = join(root, 'Object Repository');
  await mkdir(objectsDir, { recursive: true });
  const relPath = `Object Repository/${req.object.id}.obj.json`;
  await writeFile(join(root, relPath), `${JSON.stringify(req.object, null, 2)}\n`, 'utf-8');
  return relPath;
}

export async function applyHealedSelector(req: ApplyHealingRequest): Promise<string> {
  const root = resolve(req.projectDir);
  const relPath = `Object Repository/${req.objectId}.obj.json`;
  const objPath = safeResolve(root, relPath);
  const existing = TestObjectSchema.parse(JSON.parse(await readFile(objPath, 'utf-8')));

  const updatedSelectors = existing.selectors.map((s) =>
    s.type === req.healedType && s.value === req.healedValue
      ? { ...s, score: HEALED_SELECTOR_SCORE }
      : { ...s, score: Math.min(s.score, DEMOTED_SELECTOR_CAP) },
  );
  if (!updatedSelectors.some((s) => s.type === req.healedType && s.value === req.healedValue)) {
    updatedSelectors.unshift({
      type: req.healedType,
      value: req.healedValue,
      score: HEALED_SELECTOR_SCORE,
    });
  }
  updatedSelectors.sort((a, b) => b.score - a.score);

  const updated = TestObjectSchema.parse({ ...existing, selectors: updatedSelectors });
  await writeFile(objPath, `${JSON.stringify(updated, null, 2)}\n`, 'utf-8');
  return relPath;
}

export class ProjectWatcher {
  private watcher: FSWatcher | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  watch(projectDir: string, onChange: () => void): void {
    this.stop();
    try {
      this.watcher = watch(projectDir, { recursive: true }, (_event, filename) => {
        if (filename && filename.includes('Reports')) return;
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
          onChange();
        }, WATCH_DEBOUNCE_MS);
      });
    } catch {
      // Recursive fs.watch may not be supported on some Linux setups; ignore gracefully.
    }
  }

  stop(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }
}

import { existsSync, watch, type FSWatcher } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import {
  discoverCustomKeywordMetadata,
  initProject,
  loadProject,
  loadTestData,
  safeResolve,
} from '@skena/core';
import {
  ApiRequestSchema,
  ProfileSchema,
  TestCaseSchema,
  TestObjectSchema,
  TestSuiteCollectionSchema,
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
  SearchMatch,
  TreeNode,
} from '../shared/ipc.js';
import { slugify } from '../shared/slug.js';

export { safeResolve };

const WATCH_DEBOUNCE_MS = 300;
const HEALED_SELECTOR_SCORE = 0.99;
const DEMOTED_SELECTOR_CAP = 0.85;
const REPICK_FALLBACK_CAP = 0.45;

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
  const root = await initProject(projectDir, name);
  return openExistingProject(root);
}

export async function openExistingProject(projectDir: string): Promise<ProjectSummary> {
  const root = resolve(projectDir);
  const loaded = await loadProject(root);
  const tree = await buildTree(root, root);

  const testCasePaths = Array.from(loaded.testCases.keys()).filter((k) => k.endsWith('.tc.json'));
  const suitePaths = Array.from(loaded.testSuites.keys()).filter((k) => k.endsWith('.suite.json'));
  const collectionPaths = Array.from(loaded.testSuiteCollections?.keys() ?? []).filter((k) =>
    k.endsWith('.collection.json'),
  );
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
  const customKeywords = (await discoverCustomKeywordMetadata(root)).map((k) => ({
    name: k.name,
    category: k.category,
    description: k.description,
    argNames: k.argNames,
  }));
  const dataFiles = collectDataFiles(tree);

  return {
    rootDir: root,
    config: loaded.config,
    tree,
    profiles: Array.from(loaded.profiles.keys()).sort(),
    profileVariables,
    testSuites: suitePaths.sort(),
    testSuiteCollections: collectionPaths.sort(),
    testCases: testCasePaths.sort(),
    objectIds: Array.from(loaded.objects.keys()).sort(),
    apiRequestIds,
    checkpointIds,
    dataFiles,
    customKeywords,
  };
}

function collectDataFiles(nodes: TreeNode[], acc: string[] = []): string[] {
  for (const node of nodes) {
    if (node.kind === 'folder' && node.children) {
      collectDataFiles(node.children, acc);
    } else if (node.kind === 'file' && /\.(csv|xlsx)$/i.test(node.relPath)) {
      acc.push(node.relPath);
    }
  }
  return acc.sort();
}

export async function readProjectTestData(
  projectDir: string,
  relPath: string,
  sheetName?: string,
): Promise<{ columns: string[]; rows: Array<Record<string, unknown>>; totalRows: number }> {
  safeResolve(projectDir, relPath);
  const rows = await loadTestData(projectDir, relPath, sheetName);
  const colSet = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) colSet.add(key);
  }
  return {
    columns: Array.from(colSet),
    rows: rows.slice(0, 500),
    totalRows: rows.length,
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
  const full = resolveProjectReportPath(projectDir, relPath);
  return readFile(full, 'utf-8');
}

export function resolveProjectReportPath(projectDir: string, relPath: string): string {
  const norm = relPath.replace(/\\/g, '/');
  if (!norm.startsWith('Reports/') || !norm.endsWith('.html')) {
    throw new Error('Report path must be an HTML file inside Reports/');
  }
  const reportsRoot = join(resolve(projectDir), 'Reports');
  return safeResolve(reportsRoot, norm.slice('Reports/'.length));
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
  'Listeners',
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

export async function renameProjectFile(
  projectDir: string,
  relPath: string,
  newName: string,
): Promise<string> {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (PROTECTED_ROOT_ENTRIES.has(normalized)) {
    throw new Error(`Cannot rename protected project item: ${normalized || '.'}`);
  }
  const cleanName = newName.trim().replace(/[\\/]/g, '');
  if (!cleanName || cleanName === '.' || cleanName === '..') {
    throw new Error('Invalid target name');
  }
  const oldFull = safeResolve(projectDir, normalized);
  const parentRel = dirname(normalized).replace(/\\/g, '/');
  const nextRel = parentRel && parentRel !== '.' ? `${parentRel}/${cleanName}` : cleanName;
  const newFull = safeResolve(projectDir, nextRel);
  if (existsSync(newFull)) {
    throw new Error(`Target already exists: ${nextRel}`);
  }
  await rename(oldFull, newFull);
  return nextRel;
}

export async function duplicateProjectFile(projectDir: string, relPath: string): Promise<string> {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (PROTECTED_ROOT_ENTRIES.has(normalized)) {
    throw new Error(`Cannot duplicate protected project item: ${normalized || '.'}`);
  }
  const srcFull = safeResolve(projectDir, normalized);
  const st = await stat(srcFull);
  if (!st.isFile()) {
    throw new Error('Only files can be duplicated');
  }

  const parentRel = dirname(normalized).replace(/\\/g, '/');
  const fileName = basename(normalized);
  const suffixes = [
    '.tc.json',
    '.obj.json',
    '.api.json',
    '.suite.json',
    '.collection.json',
    '.checkpoint.json',
    '.json',
    '.ts',
    '.csv',
  ];
  const matchedSuffix = suffixes.find((s) => fileName.endsWith(s)) ?? '';
  const stem = matchedSuffix ? fileName.slice(0, -matchedSuffix.length) : fileName;

  let counter = 1;
  let candidateRel = '';
  let candidateFull = '';
  do {
    const tag = counter === 1 ? 'copy' : `copy-${counter}`;
    const nextFile = `${stem}-${tag}${matchedSuffix}`;
    candidateRel = parentRel && parentRel !== '.' ? `${parentRel}/${nextFile}` : nextFile;
    candidateFull = safeResolve(projectDir, candidateRel);
    counter++;
  } while (existsSync(candidateFull));

  await copyFile(srcFull, candidateFull);
  return candidateRel;
}

export async function createProjectFolder(
  projectDir: string,
  parentRelPath: string,
  folderName: string,
): Promise<string> {
  const cleanName = folderName.trim().replace(/[\\/]/g, '');
  if (!cleanName || cleanName === '.' || cleanName === '..') {
    throw new Error('Invalid folder name');
  }
  const parentNorm = parentRelPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const targetRel = parentNorm ? `${parentNorm}/${cleanName}` : cleanName;
  const full = safeResolve(projectDir, targetRel);
  await mkdir(full, { recursive: true });
  return targetRel;
}

const SEARCHABLE_EXT_RE = /\.(json|ts|js|csv|md|txt)$/i;

export async function searchProjectFiles(
  projectDir: string,
  query: string,
  options?: { exactTerm?: boolean },
): Promise<SearchMatch[]> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const root = resolve(projectDir);
  const tree = await buildTree(root, root);
  const matches: SearchMatch[] = [];

  const visit = async (nodes: TreeNode[]): Promise<void> => {
    for (const node of nodes) {
      if (matches.length >= 250) return;
      if (node.kind === 'folder' && node.children) {
        await visit(node.children);
      } else if (node.kind === 'file' && SEARCHABLE_EXT_RE.test(node.name)) {
        try {
          const raw = await readFile(safeResolve(root, node.relPath), 'utf-8');
          const lines = raw.split(/\r?\n/);
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i] ?? '';
            const low = line.toLowerCase();
            const found = options?.exactTerm
              ? low.includes(`"${needle}"`) || low.includes(`'${needle}'`) || low.includes(needle)
              : low.includes(needle);
            if (found) {
              matches.push({
                relPath: node.relPath,
                line: i + 1,
                preview: line.trim().slice(0, 140),
              });
              if (matches.length >= 250) return;
            }
          }
        } catch {
          // Ignore binary or unreadable files
        }
      }
    }
  };

  await visit(tree);
  return matches;
}

export async function findProjectUsages(projectDir: string, term: string): Promise<SearchMatch[]> {
  return searchProjectFiles(projectDir, term, { exactTerm: true });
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
        const defaultCaseRel = 'Test Cases/default-test-case.tc.json';
        firstCase = existsSync(safeResolve(req.projectDir, defaultCaseRel))
          ? defaultCaseRel
          : await createProjectItem({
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
    case 'collection': {
      relPath = `Test Suites/${slug}.collection.json`;
      const root = resolve(req.projectDir);
      let firstSuite = '';
      try {
        const loaded = await loadProject(root);
        firstSuite =
          Array.from(loaded.testSuites.keys()).find((k) => k.endsWith('.suite.json')) ?? '';
      } catch {
        // Fallback below
      }
      if (!firstSuite) {
        const defaultSuiteRel = 'Test Suites/default-suite.suite.json';
        firstSuite = existsSync(safeResolve(req.projectDir, defaultSuiteRel))
          ? defaultSuiteRel
          : await createProjectItem({
              projectDir: req.projectDir,
              kind: 'suite',
              name: 'Default Suite',
            });
      }
      payload = TestSuiteCollectionSchema.parse({
        id: `collection-${slug}`,
        name: req.name,
        executionMode: 'sequential',
        maxConcurrency: 2,
        entries: [{ suiteRef: firstSuite, browser: 'chromium', profile: 'default', enabled: true }],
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
    case 'keyword': {
      relPath = `Keywords/${slug}.ts`;
      const kwSource = `// Custom Keywords for Skena (${req.name})
export const keywords = [
  {
    name: 'custom.${slug}',
    description: '${req.name.replace(/'/g, "\\'")} custom keyword',
    argNames: ['input', 'saveAs'],
    async execute(ctx: { variables: Record<string, unknown>; log: (level: string, msg: string) => void }, args: Record<string, unknown>) {
      const value = String(args.input ?? '');
      if (args.saveAs) {
        ctx.variables[String(args.saveAs)] = value;
      }
      ctx.log('info', \`[custom.${slug}] \${value}\`);
      return { status: 'passed' as const, message: value };
    },
  },
];
`;
      const full = safeResolve(req.projectDir, relPath);
      if (existsSync(full)) {
        throw new Error(`Target already exists: ${relPath}`);
      }
      await mkdir(join(full, '..'), { recursive: true });
      await writeFile(full, kwSource, 'utf-8');
      return relPath;
    }
    case 'listener': {
      relPath = `Listeners/${slug}.ts`;
      const listenerSource = `// Test Listener Lifecycle Hooks for Skena (${req.name})
export default {
  name: '${req.name.replace(/'/g, "\\'")}',
  async beforeSuite(ctx: { suiteName: string; log: (level: string, msg: string) => void }) {
    ctx.log('info', \`[Listener] Before suite: \${ctx.suiteName}\`);
  },
  async afterSuite(ctx: { suiteName: string; result?: { status: string }; log: (level: string, msg: string) => void }) {
    ctx.log('info', \`[Listener] After suite: \${ctx.suiteName} (\${ctx.result?.status ?? 'done'})\`);
  },
  async beforeTestCase(ctx: { testCase: { name: string }; log: (level: string, msg: string) => void }) {
    ctx.log('info', \`[Listener] Before case: \${ctx.testCase.name}\`);
  },
  async afterTestCase(ctx: { testCase: { name: string }; result?: { status: string }; log: (level: string, msg: string) => void }) {
    ctx.log('info', \`[Listener] After case: \${ctx.testCase.name} (\${ctx.result?.status ?? 'done'})\`);
  },
};
`;
      const full = safeResolve(req.projectDir, relPath);
      if (existsSync(full)) {
        throw new Error(`Target already exists: ${relPath}`);
      }
      await mkdir(join(full, '..'), { recursive: true });
      await writeFile(full, listenerSource, 'utf-8');
      return relPath;
    }
    case 'dataFile': {
      relPath = `Test Data/${slug}.csv`;
      const csvSample =
        'username,password,expected\nadmin,secret123,Dashboard\nguest,guest123,Welcome\n';
      const full = safeResolve(req.projectDir, relPath);
      if (existsSync(full)) {
        throw new Error(`Target already exists: ${relPath}`);
      }
      await mkdir(join(full, '..'), { recursive: true });
      await writeFile(full, csvSample, 'utf-8');
      return relPath;
    }
  }

  const full = safeResolve(req.projectDir, relPath);
  if (existsSync(full)) {
    throw new Error(`Target already exists: ${relPath}`);
  }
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

async function collectObjectJsonFiles(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectObjectJsonFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith('.obj.json')) {
      files.push(full);
    }
  }
  return files.sort();
}

export async function findObjectFileById(
  projectDir: string,
  objectId: string,
): Promise<{ fullPath: string; relPath: string; existing?: TestObject }> {
  const root = resolve(projectDir);
  const objectsDir = join(root, 'Object Repository');
  for (const file of await collectObjectJsonFiles(objectsDir)) {
    try {
      const parsed = TestObjectSchema.safeParse(JSON.parse(await readFile(file, 'utf-8')));
      if (parsed.success && parsed.data.id === objectId) {
        return {
          fullPath: file,
          relPath: relative(root, file).replace(/\\/g, '/'),
          existing: parsed.data,
        };
      }
    } catch {
      // Skip malformed sibling object files.
    }
  }
  const fullPath = safeResolve(objectsDir, `${objectId}.obj.json`, 'Object ID');
  return {
    fullPath,
    relPath: relative(root, fullPath).replace(/\\/g, '/'),
  };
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
        const baseId =
          rec.objectCandidate.suggestedId.replace(/[^a-zA-Z0-9_-]+/g, '') || 'elRecorded';
        let candidateId = baseId;
        let suffix = 2;
        while (
          usedIds.has(candidateId) ||
          existsSync(safeResolve(objectsDir, `${candidateId}.obj.json`, 'Object ID'))
        ) {
          candidateId = `${baseId}${suffix++}`;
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
    const objFull = safeResolve(objectsDir, `${obj.id}.obj.json`, 'Object ID');
    await writeFile(objFull, `${JSON.stringify(obj, null, 2)}\n`, 'utf-8');
  }

  const baseSlug = slugify(req.caseName, 'recorded-case');
  let slug = baseSlug;
  let caseCounter = 2;
  while (existsSync(safeResolve(root, `Test Cases/${slug}.tc.json`))) {
    slug = `${baseSlug}-${caseCounter++}`;
  }
  const relPath = `Test Cases/${slug}.tc.json`;
  const fullCasePath = safeResolve(root, relPath);
  const testCase = TestCaseSchema.parse({
    id: `tc-${slug}`,
    name: req.caseName.trim(),
    description: 'Generated by Skena Recorder',
    tags: ['recorded'],
    mode: 'manual',
    steps,
  });

  await writeFile(fullCasePath, `${JSON.stringify(testCase, null, 2)}\n`, 'utf-8');
  return relPath;
}

export async function saveSpiedTestObject(req: SaveSpiedObjectRequest): Promise<string> {
  const root = resolve(req.projectDir);
  const objectsDir = join(root, 'Object Repository');
  await mkdir(objectsDir, { recursive: true });

  if (req.mergeExisting) {
    const target = await findObjectFileById(root, req.object.id);
    const seen = new Set(req.object.selectors.map((s) => `${s.type}:${s.value}`));
    const fallbacks = (target.existing?.selectors ?? [])
      .filter((s) => s.value.trim() && !seen.has(`${s.type}:${s.value}`))
      .map((s) => ({ ...s, score: Math.min(s.score, REPICK_FALLBACK_CAP) }));
    const merged = TestObjectSchema.parse({
      ...(target.existing ?? req.object),
      frame: req.object.frame ?? target.existing?.frame ?? null,
      selectors: [...req.object.selectors, ...fallbacks],
    });
    await mkdir(dirname(target.fullPath), { recursive: true });
    await writeFile(target.fullPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf-8');
    return target.relPath;
  }

  const fullPath = safeResolve(objectsDir, `${req.object.id}.obj.json`, 'Object ID');
  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, `${JSON.stringify(req.object, null, 2)}\n`, 'utf-8');
  return relative(root, fullPath).replace(/\\/g, '/');
}

export async function applyHealedSelector(req: ApplyHealingRequest): Promise<string> {
  const root = resolve(req.projectDir);
  const target = await findObjectFileById(root, req.objectId);
  const existing =
    target.existing ?? TestObjectSchema.parse(JSON.parse(await readFile(target.fullPath, 'utf-8')));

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
  await writeFile(target.fullPath, `${JSON.stringify(updated, null, 2)}\n`, 'utf-8');
  return target.relPath;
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

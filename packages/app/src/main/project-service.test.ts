import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createNewProject,
  createProjectFolder,
  createProjectItem,
  deleteProjectFile,
  duplicateProjectFile,
  findProjectUsages,
  listProjectReports,
  openExistingProject,
  readProjectTestData,
  renameProjectFile,
  searchProjectFiles,
} from './project-service.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('deleteProjectFile', () => {
  it('deletes test suites, test cases, and full report directories while protecting root items', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-delete-test-'));
    tempDirs.push(dir);

    await createNewProject(dir, 'Delete Test');
    const suiteRel = await createProjectItem({
      projectDir: dir,
      kind: 'suite',
      name: 'Smoke Suite',
    });

    let summary = await openExistingProject(dir);
    expect(summary.testSuites).toContain(suiteRel);

    await deleteProjectFile(dir, suiteRel);
    summary = await openExistingProject(dir);
    expect(summary.testSuites).not.toContain(suiteRel);
    expect(existsSync(join(dir, suiteRel))).toBe(false);

    const runDir = join(dir, 'Reports', '2026-12-13T05-44-54-897Z');
    await mkdir(runDir, { recursive: true });
    await writeFile(join(runDir, 'report.html'), '<html></html>', 'utf-8');
    await writeFile(join(runDir, 'report.json'), '{}', 'utf-8');

    expect((await listProjectReports(dir)).length).toBe(1);
    await deleteProjectFile(dir, 'Reports/2026-12-13T05-44-54-897Z/report.html');
    expect(existsSync(runDir)).toBe(false);
    expect((await listProjectReports(dir)).length).toBe(0);

    await expect(deleteProjectFile(dir, 'project.json')).rejects.toThrow(/protected/i);
    await expect(deleteProjectFile(dir, 'Test Suites')).rejects.toThrow(/protected/i);
    await expect(deleteProjectFile(dir, 'Listeners')).rejects.toThrow(/protected/i);
    await expect(deleteProjectFile(dir, '../outside.txt')).rejects.toThrow(/traversal/i);

    const kwRel = await createProjectItem({
      projectDir: dir,
      kind: 'keyword',
      name: 'Auth Helper',
    });
    const listenerRel = await createProjectItem({
      projectDir: dir,
      kind: 'listener',
      name: 'Audit Hooks',
    });
    expect(existsSync(join(dir, kwRel))).toBe(true);
    expect(existsSync(join(dir, listenerRel))).toBe(true);

    summary = await openExistingProject(dir);
    expect(summary.customKeywords.some((k) => k.name === 'custom.auth-helper')).toBe(true);
  });

  it('supports rename, duplicate, subfolder, global search, find usages, data preview, and suite collections', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skena-fase14-'));
    tempDirs.push(dir);

    await createNewProject(dir, 'Fase 14 IDE');
    const tcRel = await createProjectItem({ projectDir: dir, kind: 'testCase', name: 'Login' });
    const objRel = await createProjectItem({ projectDir: dir, kind: 'object', name: 'LoginBtn' });
    const dataRel = await createProjectItem({ projectDir: dir, kind: 'dataFile', name: 'Users' });
    const colRel = await createProjectItem({
      projectDir: dir,
      kind: 'collection',
      name: 'Cross Browser',
    });

    // Duplicate & Rename
    const copyRel = await duplicateProjectFile(dir, tcRel);
    expect(copyRel).toBe('Test Cases/login-copy.tc.json');
    const renamedRel = await renameProjectFile(dir, copyRel, 'login-v2.tc.json');
    expect(renamedRel).toBe('Test Cases/login-v2.tc.json');
    expect(existsSync(join(dir, renamedRel))).toBe(true);

    // Subfolder
    const subFolder = await createProjectFolder(dir, 'Test Cases', 'Auth');
    expect(subFolder).toBe('Test Cases/Auth');
    expect(existsSync(join(dir, subFolder))).toBe(true);

    // Global Search & Find Usages
    const hits = await searchProjectFiles(dir, 'openBrowser');
    expect(hits.length).toBeGreaterThanOrEqual(2);
    const usages = await findProjectUsages(dir, 'loginbtn');
    expect(usages.some((u) => u.relPath === objRel)).toBe(true);

    // Data preview + Collection summary
    const preview = await readProjectTestData(dir, dataRel);
    expect(preview.columns).toEqual(['username', 'password', 'expected']);
    expect(preview.totalRows).toBe(2);

    const summary = await openExistingProject(dir);
    expect(summary.dataFiles).toContain(dataRel);
    expect(summary.testSuiteCollections).toContain(colRel);
  });
});

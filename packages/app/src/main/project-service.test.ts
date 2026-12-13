import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createNewProject,
  createProjectItem,
  deleteProjectFile,
  listProjectReports,
  openExistingProject,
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
    await expect(deleteProjectFile(dir, '../outside.txt')).rejects.toThrow(/traversal/i);
  });
});

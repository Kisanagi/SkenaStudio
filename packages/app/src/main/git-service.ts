import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { GitFileStatus, GitStatusResponse } from '../shared/ipc.js';

const execFileAsync = promisify(execFile);

async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    maxBuffer: 4 * 1024 * 1024,
  });
  return stdout;
}

export async function getGitStatus(projectDir: string): Promise<GitStatusResponse> {
  try {
    const inside = (await runGit(projectDir, ['rev-parse', '--is-inside-work-tree'])).trim();
    if (inside !== 'true') {
      return { isRepo: false, branch: '', files: [] };
    }
  } catch {
    return { isRepo: false, branch: '', files: [] };
  }

  let branch = 'HEAD';
  try {
    branch = (await runGit(projectDir, ['branch', '--show-current'])).trim() || 'HEAD';
  } catch {
    branch = 'HEAD';
  }

  const raw = await runGit(projectDir, ['status', '--porcelain']);
  const files: GitFileStatus[] = [];
  for (const line of raw.split(/\r?\n/)) {
    if (line.length < 4) continue;
    const indexStatus = line[0] ?? ' ';
    const worktreeStatus = line[1] ?? ' ';
    const path = line.slice(3).trim();
    if (!path) continue;
    files.push({ path, indexStatus, worktreeStatus });
  }

  return { isRepo: true, branch, files };
}

export async function gitInit(projectDir: string): Promise<void> {
  await runGit(projectDir, ['init']);
}

export async function gitStage(projectDir: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  await runGit(projectDir, ['add', '--', ...paths]);
}

export async function gitUnstage(projectDir: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    await runGit(projectDir, ['reset', 'HEAD', '--', ...paths]);
  } catch {
    await runGit(projectDir, ['rm', '--cached', '--', ...paths]);
  }
}

export async function gitCommit(projectDir: string, message: string): Promise<string> {
  return runGit(projectDir, ['commit', '-m', message]);
}

export async function gitDiff(projectDir: string, filePath?: string): Promise<string> {
  const unstagedArgs = filePath ? ['diff', '--', filePath] : ['diff'];
  const stagedArgs = filePath ? ['diff', '--cached', '--', filePath] : ['diff', '--cached'];
  const [unstaged, staged] = await Promise.all([
    runGit(projectDir, unstagedArgs).catch(() => ''),
    runGit(projectDir, stagedArgs).catch(() => ''),
  ]);
  return [staged, unstaged].filter(Boolean).join('\n');
}

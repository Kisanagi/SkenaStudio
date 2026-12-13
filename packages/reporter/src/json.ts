import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SuiteRunResult } from '@skena/core';

export function formatJsonReport(result: SuiteRunResult): string {
  return `${JSON.stringify(result, null, 2)}\n`;
}

export async function writeJsonReport(result: SuiteRunResult, outputDir: string): Promise<string> {
  const filePath = join(outputDir, 'report.json');
  await writeFile(filePath, formatJsonReport(result), 'utf-8');
  return filePath;
}

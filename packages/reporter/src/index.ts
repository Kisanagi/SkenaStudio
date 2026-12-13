import { mkdir } from 'node:fs/promises';
import type { SuiteRunResult } from '@skena/core';
import { writeHtmlReport } from './html.js';
import { writeJsonReport } from './json.js';
import { writeJUnitReport } from './junit.js';

export * from './html.js';
export * from './json.js';
export * from './junit.js';

export interface WrittenReports {
  jsonPath: string;
  junitPath: string;
  htmlPath: string;
}

export async function writeAllReports(
  result: SuiteRunResult,
  outputDir: string,
): Promise<WrittenReports> {
  await mkdir(outputDir, { recursive: true });
  const [jsonPath, junitPath, htmlPath] = await Promise.all([
    writeJsonReport(result, outputDir),
    writeJUnitReport(result, outputDir),
    writeHtmlReport(result, outputDir),
  ]);
  return { jsonPath, junitPath, htmlPath };
}

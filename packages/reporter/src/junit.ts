import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SuiteRunResult } from '@skena/core';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function formatJUnitReport(result: SuiteRunResult): string {
  const total = result.cases.length;
  const failures = result.cases.filter((c) => c.status === 'failed').length;
  const skipped = result.cases.filter(
    (c) => c.status === 'skipped' || c.status === 'aborted',
  ).length;
  const suiteTimeSec = (result.durationMs / 1000).toFixed(3);

  const testCasesXml = result.cases
    .map((tc) => {
      const timeSec = (tc.durationMs / 1000).toFixed(3);
      const attrs = `classname="${escapeXml(result.suiteName)}" name="${escapeXml(tc.caseName)}" time="${timeSec}"`;
      if (tc.status === 'failed') {
        const failedStep = tc.steps.find((s) => s.status === 'failed');
        const message = failedStep?.error ?? 'Test case failed';
        const detail = tc.steps
          .map((s) => `[${s.status.toUpperCase()}] ${s.keyword}${s.error ? `: ${s.error}` : ''}`)
          .join('\n');
        return `    <testcase ${attrs}>\n      <failure message="${escapeXml(message)}">${escapeXml(detail)}</failure>\n    </testcase>`;
      }
      if (tc.status === 'skipped' || tc.status === 'aborted') {
        return `    <testcase ${attrs}>\n      <skipped />\n    </testcase>`;
      }
      return `    <testcase ${attrs} />`;
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites name="${escapeXml(result.projectName)}" tests="${total}" failures="${failures}" skipped="${skipped}" time="${suiteTimeSec}">`,
    `  <testsuite name="${escapeXml(result.suiteName)}" tests="${total}" failures="${failures}" skipped="${skipped}" time="${suiteTimeSec}" timestamp="${escapeXml(result.startedAt)}">`,
    testCasesXml,
    '  </testsuite>',
    '</testsuites>',
    '',
  ].join('\n');
}

export async function writeJUnitReport(result: SuiteRunResult, outputDir: string): Promise<string> {
  const filePath = join(outputDir, 'junit.xml');
  await writeFile(filePath, formatJUnitReport(result), 'utf-8');
  return filePath;
}

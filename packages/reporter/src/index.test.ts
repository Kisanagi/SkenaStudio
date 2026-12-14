import type { SuiteRunResult } from '@skena/core';
import { describe, expect, it } from 'vitest';
import { formatHtmlReport, formatJsonReport, formatJUnitReport } from './index.js';

const sampleResult: SuiteRunResult = {
  suiteId: 'suite-smoke',
  suiteName: 'Smoke Suite',
  projectName: 'Demo Project',
  browser: 'chromium',
  profile: 'default',
  status: 'failed',
  startedAt: '2026-12-13T04:00:00.000Z',
  finishedAt: '2026-12-13T04:00:02.000Z',
  durationMs: 2000,
  cases: [
    {
      caseId: 'tc-1',
      caseName: 'Login Success',
      status: 'passed',
      durationMs: 900,
      attempts: 1,
      steps: [{ stepId: 's1', keyword: 'openBrowser', status: 'passed', durationMs: 900 }],
    },
    {
      caseId: 'tc-2',
      caseName: 'Login Bad Password',
      status: 'failed',
      durationMs: 1100,
      attempts: 1,
      steps: [
        {
          stepId: 's1',
          keyword: 'verifyText',
          status: 'failed',
          durationMs: 1100,
          error: 'Expected "Welcome" got "Invalid"',
        },
      ],
    },
  ],
};

describe('@skena/reporter', () => {
  it('formats JSON report', () => {
    const parsed = JSON.parse(formatJsonReport(sampleResult)) as SuiteRunResult;
    expect(parsed.suiteId).toBe('suite-smoke');
    expect(parsed.cases).toHaveLength(2);
  });

  it('formats JUnit XML report with failures', () => {
    const xml = formatJUnitReport(sampleResult);
    expect(xml).toContain('<testsuite name="Smoke Suite" tests="2" failures="1"');
    expect(xml).toContain(
      '<failure message="Expected &quot;Welcome&quot; got &quot;Invalid&quot;">',
    );
  });

  it('formats HTML report and escapes HTML in step messages and errors', () => {
    const xssResult: SuiteRunResult = {
      ...sampleResult,
      cases: [
        {
          ...sampleResult.cases[1]!,
          steps: [
            {
              stepId: 's1',
              keyword: 'verifyText',
              status: 'failed',
              durationMs: 100,
              message: '<b>unsafe</b>',
              error: '<script>alert("xss")</script>',
            },
          ],
        },
      ],
    };
    const html = formatHtmlReport(xssResult);
    expect(html).toContain('Smoke Suite');
    expect(html).toContain('Login Bad Password');
    expect(html).toContain('FAILED');
    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(html).toContain('&lt;b&gt;unsafe&lt;/b&gt;');
  });
});

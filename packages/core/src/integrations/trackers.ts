import type { SuiteRunResult } from '../types.js';

export type TrackerProvider = 'jira' | 'testrail' | 'xray' | 'azure-devops';

export interface TrackerConfig {
  provider: TrackerProvider;
  baseUrl: string;
  username?: string;
  token: string;
  projectKey?: string;
  issueType?: string;
  testRailRunId?: string;
  azureOrg?: string;
  azureProject?: string;
}

export interface TrackerPublishResult {
  provider: TrackerProvider;
  ok: boolean;
  status: number;
  message: string;
  createdId?: string;
}

const TRACKER_HTTP_TIMEOUT_MS = 20000;

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildFailureSummary(result: SuiteRunResult): {
  title: string;
  body: string;
  failedCount: number;
} {
  const failed = result.cases.filter((c) => c.status === 'failed');
  const lines = [
    `Project: ${result.projectName}`,
    `Suite: ${result.suiteName}`,
    `Status: ${result.status.toUpperCase()}`,
    `Browser: ${result.browser} | Profile: ${result.profile} | Duration: ${result.durationMs}ms`,
    `Passed: ${result.cases.length - failed.length} / ${result.cases.length}`,
  ];
  for (const tc of failed) {
    const failedStep = tc.steps.find((s) => s.status === 'failed');
    lines.push(
      `- [FAILED] ${tc.caseName}: ${failedStep ? `${failedStep.keyword} (${failedStep.error ?? failedStep.message ?? 'failed'})` : 'failed'}`,
    );
  }
  return {
    title: `[Skena] ${result.suiteName} — ${failed.length} failed test(s)`,
    body: lines.join('\n'),
    failedCount: failed.length,
  };
}

export async function publishToTracker(
  config: TrackerConfig,
  result: SuiteRunResult,
  junitXml?: string,
): Promise<TrackerPublishResult> {
  const base = stripTrailingSlash(config.baseUrl);
  const summary = buildFailureSummary(result);

  if (config.provider === 'jira') {
    const auth = Buffer.from(`${config.username ?? ''}:${config.token}`).toString('base64');
    const payload = {
      fields: {
        project: { key: config.projectKey ?? 'QA' },
        summary: summary.title,
        description: {
          type: 'doc',
          version: 1,
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: summary.body }],
            },
          ],
        },
        issuetype: { name: config.issueType ?? 'Bug' },
      },
    };
    const res = await fetch(`${base}/rest/api/3/issue`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TRACKER_HTTP_TIMEOUT_MS),
    });
    const text = await res.text();
    let createdId: string | undefined;
    try {
      const parsed = JSON.parse(text) as { key?: string; id?: string };
      createdId = parsed.key ?? parsed.id;
    } catch {
      // ignore non-json
    }
    return {
      provider: 'jira',
      ok: res.ok,
      status: res.status,
      createdId,
      message: res.ok
        ? `Created Jira issue ${createdId ?? ''}`.trim()
        : `Jira error ${res.status}: ${text}`,
    };
  }

  if (config.provider === 'testrail') {
    if (!config.testRailRunId) {
      throw new Error('TestRail requires testRailRunId');
    }
    const auth = Buffer.from(`${config.username ?? ''}:${config.token}`).toString('base64');
    const resultsPayload = {
      results: result.cases.map((tc, idx) => {
        const numericId = Number.parseInt(tc.caseId.replace(/\D+/g, ''), 10) || idx + 1;
        return {
          case_id: numericId,
          status_id: tc.status === 'passed' ? 1 : 5,
          comment: `${tc.caseName} (${tc.durationMs}ms)`,
          elapsed: `${Math.max(1, Math.round(tc.durationMs / 1000))}s`,
        };
      }),
    };
    const res = await fetch(
      `${base}/index.php?/api/v2/add_results_for_cases/${encodeURIComponent(config.testRailRunId)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(resultsPayload),
        signal: AbortSignal.timeout(TRACKER_HTTP_TIMEOUT_MS),
      },
    );
    const text = await res.text();
    return {
      provider: 'testrail',
      ok: res.ok,
      status: res.status,
      message: res.ok
        ? `Published ${result.cases.length} result(s) to TestRail run #${config.testRailRunId}`
        : `TestRail error ${res.status}: ${text}`,
    };
  }

  if (config.provider === 'xray') {
    const projectParam = config.projectKey
      ? `?projectKey=${encodeURIComponent(config.projectKey)}`
      : '';
    const xmlBody =
      junitXml ??
      `<testsuite name="${escapeXmlAttr(result.suiteName)}" tests="${result.cases.length}">${result.cases
        .map(
          (c) =>
            `<testcase name="${escapeXmlAttr(c.caseName)}" time="${(c.durationMs / 1000).toFixed(3)}"/>`,
        )
        .join('')}</testsuite>`;
    const res = await fetch(`${base}/api/v2/import/execution/junit${projectParam}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/xml',
      },
      body: xmlBody,
      signal: AbortSignal.timeout(TRACKER_HTTP_TIMEOUT_MS),
    });
    const text = await res.text();
    let createdId: string | undefined;
    try {
      const parsed = JSON.parse(text) as { key?: string; id?: string };
      createdId = parsed.key ?? parsed.id;
    } catch {
      // ignore
    }
    return {
      provider: 'xray',
      ok: res.ok,
      status: res.status,
      createdId,
      message: res.ok
        ? `Imported JUnit execution to Xray (${createdId ?? 'ok'})`
        : `Xray error ${res.status}: ${text}`,
    };
  }

  // azure-devops
  const project = encodeURIComponent(config.azureProject ?? config.projectKey ?? 'Default');
  const auth = Buffer.from(`:${config.token}`).toString('base64');
  const patchDoc = [
    { op: 'add', path: '/fields/System.Title', value: summary.title },
    { op: 'add', path: '/fields/System.Description', value: summary.body.replace(/\n/g, '<br/>') },
  ];
  const res = await fetch(`${base}/${project}/_apis/wit/workitems/$Bug?api-version=7.1`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json-patch+json',
    },
    body: JSON.stringify(patchDoc),
    signal: AbortSignal.timeout(TRACKER_HTTP_TIMEOUT_MS),
  });
  const text = await res.text();
  let createdId: string | undefined;
  try {
    const parsed = JSON.parse(text) as { id?: number | string };
    createdId = parsed.id !== undefined ? String(parsed.id) : undefined;
  } catch {
    // ignore
  }
  return {
    provider: 'azure-devops',
    ok: res.ok,
    status: res.status,
    createdId,
    message: res.ok
      ? `Created Azure DevOps Bug #${createdId ?? ''}`.trim()
      : `Azure DevOps error ${res.status}: ${text}`,
  };
}

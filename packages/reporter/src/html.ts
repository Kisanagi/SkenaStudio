import { writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import type { SuiteRunResult } from '@skena/core';

const SKENA_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="32" height="32" fill="none" style="flex-shrink:0"><rect x="24" y="24" width="976" height="976" rx="212" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="18"/><g transform="translate(512 512) scale(3.05) translate(-255 -231)"><path d="M 232 158 L 308 158 L 290 180 L 214 180 Z" fill="#12B76A"/><path d="M 212 158 L 232 158 L 198 198 Q 190 210 200 222 L 252 284 Q 256 292 248 298 Q 242 302 236 296 L 178 232 Q 160 210 178 186 Z" fill="#0B1B3B"/><path d="M 232 198 L 256 222 L 354 130 L 256 264 L 214 220 Z" fill="#0B1B3B"/><path d="M 290 230 L 308 212 L 342 246 L 256 332 L 194 270 L 228 270 L 256 298 L 308 246 Z" fill="#0B1B3B"/><line x1="194" y1="248" x2="162" y2="280" stroke="#0B1B3B" stroke-width="6" stroke-linecap="round"/><circle cx="154" cy="288" r="18" fill="#0B1B3B"/><circle cx="154" cy="288" r="8" fill="#12B76A"/><line x1="322" y1="230" x2="348" y2="204" stroke="#0B1B3B" stroke-width="6" stroke-linecap="round"/><circle cx="356" cy="196" r="18" fill="#0B1B3B"/><circle cx="356" cy="196" r="8" fill="#12B76A"/></g></svg>`;

const SKENA_FAVICON_DATA_URI = `data:image/svg+xml,${encodeURIComponent(SKENA_LOGO_SVG)}`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatHtmlReport(result: SuiteRunResult, outputDir?: string): string {
  const passed = result.cases.filter((c) => c.status === 'passed').length;
  const failed = result.cases.filter((c) => c.status === 'failed').length;
  const skipped = result.cases.length - passed - failed;

  const casesHtml = result.cases
    .map((tc) => {
      const stepsRows = tc.steps
        .map((step) => {
          const screenshotLink = step.screenshotPath
            ? `<a href="${escapeHtml(
                (outputDir
                  ? relative(outputDir, step.screenshotPath)
                  : step.screenshotPath
                ).replace(/\\/g, '/'),
              )}" target="_blank">Screenshot</a>`
            : '';
          const details = [
            step.message ? escapeHtml(step.message) : '',
            step.error ? escapeHtml(step.error) : '',
            screenshotLink,
          ]
            .filter(Boolean)
            .join(' · ');
          return `<tr>
            <td>${escapeHtml(step.stepId)}</td>
            <td><code>${escapeHtml(step.keyword)}</code></td>
            <td>${escapeHtml(step.description ?? '')}</td>
            <td><span class="badge ${step.status}">${step.status.toUpperCase()}</span></td>
            <td>${step.durationMs} ms</td>
            <td>${details}</td>
          </tr>`;
        })
        .join('\n');

      const relHref = (p: string) =>
        escapeHtml((outputDir ? relative(outputDir, p) : p).replace(/\\/g, '/'));
      const artifactLinks = [
        tc.tracePath ? `<a href="${relHref(tc.tracePath)}" target="_blank">Trace (.zip)</a>` : '',
        tc.videoPath ? `<a href="${relHref(tc.videoPath)}" target="_blank">Video (.webm)</a>` : '',
        tc.harPath ? `<a href="${relHref(tc.harPath)}" target="_blank">HAR (.har)</a>` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      return `<section class="case">
        <h2>
          <span class="badge ${tc.status}">${tc.status.toUpperCase()}</span>
          ${escapeHtml(tc.caseName)}
          <small>(${tc.durationMs} ms · attempts: ${tc.attempts}${artifactLinks ? ` · ${artifactLinks}` : ''})</small>
        </h2>
        <table>
          <thead>
            <tr><th>Step</th><th>Keyword</th><th>Description</th><th>Status</th><th>Duration</th><th>Details</th></tr>
          </thead>
          <tbody>${stepsRows}</tbody>
        </table>
      </section>`;
    })
    .join('\n');

  const healedSection =
    result.healedSelectors && result.healedSelectors.length > 0
      ? `<section class="case" style="border-left: 4px solid #f59e0b;">
          <h2>Self-Healed Selectors (${result.healedSelectors.length})</h2>
          <table>
            <thead>
              <tr><th>Object ID</th><th>Original Selector</th><th>Healed With</th><th>Time</th></tr>
            </thead>
            <tbody>
              ${result.healedSelectors
                .map(
                  (h) => `<tr>
                    <td><code>${escapeHtml(h.objectId)}</code></td>
                    <td><code>${escapeHtml(h.originalSelector.type)}: ${escapeHtml(h.originalSelector.value)}</code></td>
                    <td><code>${escapeHtml(h.healedSelector.type)}: ${escapeHtml(h.healedSelector.value)}</code></td>
                    <td>${escapeHtml(h.timestamp)}</td>
                  </tr>`,
                )
                .join('\n')}
            </tbody>
          </table>
        </section>`
      : '';

  const relTopHref = (p: string) =>
    escapeHtml((outputDir ? relative(outputDir, p) : p).replace(/\\/g, '/'));
  const visualSection =
    result.visualDiffs && result.visualDiffs.length > 0
      ? `<section class="case" style="border-left: 4px solid #6366f1;">
          <h2>Visual Regression Diffs (${result.visualDiffs.length})</h2>
          <table>
            <thead>
              <tr><th>Snapshot</th><th>Status</th><th>Mismatch</th><th>Threshold</th><th>Artifacts</th></tr>
            </thead>
            <tbody>
              ${result.visualDiffs
                .map((v) => {
                  const pct = (v.mismatchRatio * 100).toFixed(3);
                  const maxPct = (v.threshold * 100).toFixed(3);
                  const links = [
                    `<a href="${relTopHref(v.baselinePath)}" target="_blank">Baseline</a>`,
                    `<a href="${relTopHref(v.actualPath)}" target="_blank">Actual</a>`,
                    v.diffPath
                      ? `<a href="${relTopHref(v.diffPath)}" target="_blank">Diff</a>`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  return `<tr>
                    <td><code>${escapeHtml(v.name)}</code>${v.isNewBaseline ? ' <small>(new baseline)</small>' : ''}</td>
                    <td><span class="badge ${v.passed ? 'passed' : 'failed'}">${v.passed ? 'PASSED' : 'FAILED'}</span></td>
                    <td>${pct}% (${v.mismatchPixels}/${v.totalPixels} px)</td>
                    <td>&le; ${maxPct}%</td>
                    <td>${links}</td>
                  </tr>`;
                })
                .join('\n')}
            </tbody>
          </table>
        </section>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <link rel="icon" type="image/svg+xml" href="${SKENA_FAVICON_DATA_URI}" />
  <title>Skena Report — ${escapeHtml(result.suiteName)}</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 24px; color: #111827; background: #f9fafb; }
    header { background: #fff; padding: 20px; border-radius: 8px; border: 1px solid #e5e7eb; margin-bottom: 20px; }
    .meta { color: #4b5563; font-size: 14px; }
    .stats { display: flex; gap: 16px; margin-top: 12px; }
    .stat { padding: 8px 14px; border-radius: 6px; background: #f3f4f6; font-weight: 600; }
    .case { background: #fff; padding: 16px; border-radius: 8px; border: 1px solid #e5e7eb; margin-bottom: 16px; }
    .case h2 { margin-top: 0; font-size: 18px; display: flex; align-items: center; gap: 10px; }
    .case small { color: #6b7280; font-weight: 400; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { text-align: left; padding: 8px; border-bottom: 1px solid #e5e7eb; }
    th { background: #f9fafb; }
    .badge { padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .passed { background: #dcfce7; color: #166534; }
    .failed { background: #fee2e2; color: #991b1b; }
    .skipped, .aborted { background: #f3f4f6; color: #374151; }
  </style>
</head>
<body>
  <header>
    <h1 style="display:flex;align-items:center;gap:10px;margin-top:0">${SKENA_LOGO_SVG}<span>${escapeHtml(result.suiteName)}</span> <span class="badge ${result.status}">${result.status.toUpperCase()}</span></h1>
    <div class="meta">Project: ${escapeHtml(result.projectName)} · Browser: ${escapeHtml(result.browser)} · Profile: ${escapeHtml(result.profile)} · Duration: ${result.durationMs} ms</div>
    <div class="stats">
      <div class="stat">Total: ${result.cases.length}</div>
      <div class="stat passed">Passed: ${passed}</div>
      <div class="stat failed">Failed: ${failed}</div>
      <div class="stat skipped">Skipped: ${skipped}</div>
    </div>
  </header>
  ${healedSection}
  ${visualSection}
  ${casesHtml}
</body>
</html>
`;
}

export async function writeHtmlReport(result: SuiteRunResult, outputDir: string): Promise<string> {
  const filePath = join(outputDir, 'report.html');
  await writeFile(filePath, formatHtmlReport(result, outputDir), 'utf-8');
  return filePath;
}

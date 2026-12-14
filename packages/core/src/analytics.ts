import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SuiteRunResult } from './types.js';

export interface RunTrendPoint {
  runId: string;
  suiteName: string;
  startedAt: string;
  status: string;
  passed: number;
  failed: number;
  total: number;
  passRate: number;
  durationMs: number;
}

export interface FlakyCaseMetric {
  caseName: string;
  runs: number;
  passes: number;
  fails: number;
  flips: number;
  flakinessScore: number;
  lastStatus: string;
}

export interface SlowCaseMetric {
  caseName: string;
  runs: number;
  avgDurationMs: number;
  maxDurationMs: number;
}

export interface ProjectAnalyticsSummary {
  totalRuns: number;
  totalCaseExecutions: number;
  overallPassRate: number;
  averageRunDurationMs: number;
  recentTrend: RunTrendPoint[];
  flakyCases: FlakyCaseMetric[];
  slowestCases: SlowCaseMetric[];
}

export function computeAnalyticsFromReports(
  reports: Array<{ runId: string; report: SuiteRunResult }>,
): ProjectAnalyticsSummary {
  const sorted = [...reports].sort((a, b) =>
    (a.report.startedAt || a.runId).localeCompare(b.report.startedAt || b.runId),
  );

  const trend: RunTrendPoint[] = [];
  const caseHistory = new Map<string, { statuses: string[]; durations: number[] }>();
  let totalPassedCases = 0;
  let totalCaseExecutions = 0;
  let totalRunDuration = 0;

  for (const { runId, report } of sorted) {
    const cases = Array.isArray(report.cases) ? report.cases : [];
    const passed = cases.filter((c) => c.status === 'passed').length;
    const failed = cases.filter((c) => c.status === 'failed').length;
    const total = cases.length;
    totalPassedCases += passed;
    totalCaseExecutions += total;
    totalRunDuration += Number(report.durationMs) || 0;

    trend.push({
      runId,
      suiteName: report.suiteName,
      startedAt: report.startedAt,
      status: report.status,
      passed,
      failed,
      total,
      passRate: total > 0 ? Math.round((passed / total) * 1000) / 10 : 0,
      durationMs: Number(report.durationMs) || 0,
    });

    for (const tc of cases) {
      const key = tc.caseName || tc.caseId;
      let hist = caseHistory.get(key);
      if (!hist) {
        hist = { statuses: [], durations: [] };
        caseHistory.set(key, hist);
      }
      hist.statuses.push(tc.status);
      hist.durations.push(Number(tc.durationMs) || 0);
    }
  }

  const flakyCases: FlakyCaseMetric[] = [];
  const slowestCases: SlowCaseMetric[] = [];

  for (const [caseName, hist] of caseHistory.entries()) {
    const runs = hist.statuses.length;
    const passes = hist.statuses.filter((s) => s === 'passed').length;
    const fails = hist.statuses.filter((s) => s === 'failed').length;
    let flips = 0;
    for (let i = 1; i < hist.statuses.length; i++) {
      if (hist.statuses[i] !== hist.statuses[i - 1]) flips++;
    }
    const flakinessScore =
      runs > 1 && passes > 0 && fails > 0 ? Math.round((flips / (runs - 1)) * 100) : 0;

    if (flakinessScore > 0) {
      flakyCases.push({
        caseName,
        runs,
        passes,
        fails,
        flips,
        flakinessScore,
        lastStatus: hist.statuses[hist.statuses.length - 1] ?? 'unknown',
      });
    }

    const totalDur = hist.durations.reduce((a, b) => a + b, 0);
    const maxDurationMs = hist.durations.reduce((a, b) => Math.max(a, b), 0);
    slowestCases.push({
      caseName,
      runs,
      avgDurationMs: Math.round(totalDur / Math.max(1, runs)),
      maxDurationMs,
    });
  }

  flakyCases.sort((a, b) => b.flakinessScore - a.flakinessScore || b.flips - a.flips);
  slowestCases.sort((a, b) => b.avgDurationMs - a.avgDurationMs);

  return {
    totalRuns: sorted.length,
    totalCaseExecutions,
    overallPassRate:
      totalCaseExecutions > 0
        ? Math.round((totalPassedCases / totalCaseExecutions) * 1000) / 10
        : 0,
    averageRunDurationMs: sorted.length > 0 ? Math.round(totalRunDuration / sorted.length) : 0,
    recentTrend: trend.slice(-30),
    flakyCases: flakyCases.slice(0, 20),
    slowestCases: slowestCases.slice(0, 15),
  };
}

export async function analyzeProjectReports(projectDir: string): Promise<ProjectAnalyticsSummary> {
  const reportsDir = join(projectDir, 'Reports');
  let entries;
  try {
    entries = await readdir(reportsDir, { withFileTypes: true });
  } catch {
    return computeAnalyticsFromReports([]);
  }

  const parsed: Array<{ runId: string; report: SuiteRunResult }> = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const jsonPath = join(reportsDir, entry.name, 'report.json');
    try {
      const raw = await readFile(jsonPath, 'utf-8');
      const report = JSON.parse(raw) as SuiteRunResult;
      if (report && Array.isArray(report.cases)) {
        parsed.push({ runId: entry.name, report });
      }
    } catch {
      // Ignore incomplete or non-JSON report directories
    }
  }

  return computeAnalyticsFromReports(parsed);
}

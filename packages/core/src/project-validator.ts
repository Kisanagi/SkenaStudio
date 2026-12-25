import type { LoadedProject } from './types.js';
import { validateTestCaseStatic, type ValidationIssue } from './validator.js';

export function validateProjectStatic(
  project: LoadedProject,
  knownKeywords?: readonly string[],
  profileName?: string,
): ValidationIssue[] {
  const issues: ValidationIssue[] = (project.loadErrors ?? []).map((err) => ({
    severity: 'error',
    file: err.file,
    message: err.message,
  }));
  const activeProfile =
    project.profiles.get(profileName ?? project.config.defaultProfile) ??
    project.profiles.values().next().value;

  const objectIds = Array.from(project.objects.keys());
  const apiRequestIds = Array.from(project.apiRequests.keys());
  const checkpointIds = Array.from(project.checkpoints.keys());
  const profileVariableNames = activeProfile ? Object.keys(activeProfile.variables) : undefined;

  for (const [key, testCase] of project.testCases.entries()) {
    if (!key.endsWith('.tc.json')) continue;
    issues.push(
      ...validateTestCaseStatic(testCase, {
        file: key,
        knownKeywords,
        objectIds,
        apiRequestIds,
        checkpointIds,
        profileVariableNames,
      }),
    );
  }

  for (const [key, suite] of project.testSuites.entries()) {
    if (!key.endsWith('.suite.json')) continue;
    for (const caseRef of suite.testCases) {
      const normalized = caseRef.replace(/\\/g, '/');
      if (!project.testCases.has(normalized)) {
        issues.push({
          severity: 'error',
          file: key,
          field: 'testCases',
          message: `Test Case "${caseRef}" yang direferensikan oleh suite "${suite.name}" tidak ditemukan.`,
        });
      }
    }
  }

  return issues;
}

export interface CheckpointComparison {
  matched: boolean;
  diffs: string[];
}

function diffValues(expected: unknown, actual: unknown, path: string, diffs: string[]): void {
  if (expected === actual) return;

  if (
    expected === null ||
    actual === null ||
    typeof expected !== 'object' ||
    typeof actual !== 'object'
  ) {
    diffs.push(`${path}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    return;
  }

  if (Array.isArray(expected) || Array.isArray(actual)) {
    if (!Array.isArray(expected) || !Array.isArray(actual)) {
      diffs.push(`${path}: type mismatch (array vs object)`);
      return;
    }
    const maxLen = Math.max(expected.length, actual.length);
    if (expected.length !== actual.length) {
      diffs.push(`${path}.length: expected ${expected.length}, got ${actual.length}`);
    }
    for (let i = 0; i < maxLen; i++) {
      diffValues(expected[i], actual[i], `${path}[${i}]`, diffs);
    }
    return;
  }

  const expObj = expected as Record<string, unknown>;
  const actObj = actual as Record<string, unknown>;
  const keys = new Set([...Object.keys(expObj), ...Object.keys(actObj)]);
  for (const key of keys) {
    diffValues(expObj[key], actObj[key], `${path}.${key}`, diffs);
  }
}

export function compareCheckpoint(expected: unknown, actual: unknown): CheckpointComparison {
  const diffs: string[] = [];
  diffValues(expected, actual, '$', diffs);
  return { matched: diffs.length === 0, diffs };
}

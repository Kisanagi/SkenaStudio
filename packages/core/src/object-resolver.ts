import type { SelectorCandidate, TestObject } from '@skena/schema';

export function sortSelectorsByScore(selectors: SelectorCandidate[]): SelectorCandidate[] {
  return [...selectors].sort((a, b) => b.score - a.score);
}

export function resolveTestObject(
  objects: Map<string, TestObject>,
  objectId: string,
): { object: TestObject; selectors: SelectorCandidate[] } {
  const obj = objects.get(objectId);
  if (!obj) {
    throw new Error(`Test Object "${objectId}" not found in Object Repository`);
  }
  return {
    object: obj,
    selectors: sortSelectorsByScore(obj.selectors),
  };
}

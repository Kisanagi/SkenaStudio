import type { KeywordMeta } from '../shared/ipc.js';

export const AI_DEFAULT_MAX_TOKENS = 2048;
export const AI_DEFAULT_TEMPERATURE = 0.1;

export function buildTestCaseSystemPrompt(keywords: KeywordMeta[], objectIds: string[]): string {
  const keywordSummary = keywords
    .map((k) => `- ${k.name}(${k.argNames.join(', ')}): ${k.description}`)
    .join('\n');

  return [
    'You are an Skena test automation generator.',
    'Return ONLY a single valid JSON object matching this exact schema (no markdown, no explanation):',
    '{"id":"tc-slug","name":"Case Name","description":"...","tags":["ai"],"mode":"manual","steps":[{"id":"step-1","keyword":"openBrowser","args":{"url":"https://..."},"description":"...","enabled":true,"continueOnFailure":false}]}',
    'Available keywords:',
    keywordSummary,
    objectIds.length > 0
      ? `Existing Object Repository IDs you may reference in args.objectId: ${objectIds.join(', ')}`
      : 'Use args.selector (CSS selector) when targeting web elements.',
  ].join('\n');
}

export function buildTestCaseUserPrompt(caseName: string, scenario: string): string {
  return `Test Case Name: ${caseName}\nScenario:\n${scenario}`;
}

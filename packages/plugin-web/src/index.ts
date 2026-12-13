import type { KeywordDefinition, KeywordRegistry } from '@skena/core';
import { actionKeywords } from './keywords/actions.js';
import { navigationKeywords } from './keywords/navigation.js';
import { utilityKeywords } from './keywords/utility.js';
import { verificationKeywords } from './keywords/verification.js';

export * from './session.js';

export const webKeywords: Array<KeywordDefinition<unknown>> = [
  ...navigationKeywords,
  ...actionKeywords,
  ...verificationKeywords,
  ...utilityKeywords,
];

export function registerWebPlugin(registry: KeywordRegistry): void {
  registry.registerAll(webKeywords);
}

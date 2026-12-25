import {
  ApiRequestSchema,
  ProfileSchema,
  SelectorCandidateSchema,
  TestCaseSchema,
  TestObjectSchema,
  TestSuiteCollectionSchema,
  TestSuiteSchema,
  type ProfileValue,
} from '@skena/schema';
import { z } from 'zod';

export const DraftTestObjectSchema = TestObjectSchema.extend({
  id: z.string(),
  name: z.string(),
  selectors: z.array(SelectorCandidateSchema.extend({ value: z.string() })).min(1),
});

export const DraftProfileSchema = ProfileSchema.extend({
  name: z.string(),
});

export const DraftTestCaseSchema = TestCaseSchema.extend({
  id: z.string(),
  name: z.string(),
});

export const DraftTestSuiteSchema = TestSuiteSchema.extend({
  id: z.string(),
  name: z.string(),
});

export const DraftCollectionSchema = TestSuiteCollectionSchema.extend({
  id: z.string(),
  name: z.string(),
});

export const DraftApiRequestSchema = ApiRequestSchema.extend({
  id: z.string(),
  name: z.string(),
  url: z.string(),
});

export type ProfileVarKind = 'string' | 'number' | 'boolean';

export function detectProfileVarKind(val: ProfileValue): ProfileVarKind {
  if (typeof val === 'boolean') return 'boolean';
  if (typeof val === 'number') return 'number';
  return 'string';
}

export function coerceProfileVarValue(raw: string, kind: ProfileVarKind): ProfileValue {
  if (kind === 'boolean') return raw.trim().toLowerCase() === 'true';
  if (kind === 'number') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }
  return raw;
}

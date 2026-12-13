import { z } from 'zod';

export const LogLevelSchema = z.enum(['debug', 'info', 'warn', 'error']);
export type LogLevel = z.infer<typeof LogLevelSchema>;

export const RunStatusSchema = z.enum(['passed', 'failed', 'skipped', 'aborted']);
export type RunStatus = z.infer<typeof RunStatusSchema>;

const BaseEventSchema = z.object({
  timestamp: z.string().datetime(),
});

export const EngineEventSchema = z.discriminatedUnion('type', [
  BaseEventSchema.extend({
    type: z.literal('suite:start'),
    suiteId: z.string(),
    suiteName: z.string(),
  }),
  BaseEventSchema.extend({
    type: z.literal('suite:end'),
    suiteId: z.string(),
    status: RunStatusSchema,
    durationMs: z.number().nonnegative(),
  }),
  BaseEventSchema.extend({
    type: z.literal('case:start'),
    caseId: z.string(),
    caseName: z.string(),
  }),
  BaseEventSchema.extend({
    type: z.literal('case:end'),
    caseId: z.string(),
    status: RunStatusSchema,
    durationMs: z.number().nonnegative(),
  }),
  BaseEventSchema.extend({
    type: z.literal('step:start'),
    caseId: z.string(),
    stepId: z.string(),
    keyword: z.string(),
  }),
  BaseEventSchema.extend({
    type: z.literal('step:pass'),
    caseId: z.string(),
    stepId: z.string(),
    durationMs: z.number().nonnegative(),
    message: z.string().optional(),
  }),
  BaseEventSchema.extend({
    type: z.literal('step:fail'),
    caseId: z.string(),
    stepId: z.string(),
    durationMs: z.number().nonnegative(),
    error: z.string(),
    screenshotPath: z.string().optional(),
  }),
  BaseEventSchema.extend({
    type: z.literal('step:healed'),
    objectId: z.string(),
    originalType: z.string(),
    originalValue: z.string(),
    healedType: z.string(),
    healedValue: z.string(),
  }),
  BaseEventSchema.extend({
    type: z.literal('debug:paused'),
    caseId: z.string(),
    stepId: z.string(),
    stepIndex: z.number().int().nonnegative(),
    keyword: z.string(),
    reason: z.enum(['breakpoint', 'step', 'pause']),
    variables: z.record(z.unknown()),
    profileVariables: z.record(z.unknown()),
  }),
  BaseEventSchema.extend({
    type: z.literal('debug:resumed'),
    caseId: z.string(),
    stepId: z.string(),
    mode: z.enum(['continue', 'step']),
  }),
  BaseEventSchema.extend({
    type: z.literal('log'),
    level: LogLevelSchema,
    message: z.string(),
  }),
]);

export type EngineEvent = z.infer<typeof EngineEventSchema>;

export function serializeEvent(event: EngineEvent): string {
  return JSON.stringify(EngineEventSchema.parse(event));
}

export function parseEvent(line: string): EngineEvent {
  return EngineEventSchema.parse(JSON.parse(line));
}

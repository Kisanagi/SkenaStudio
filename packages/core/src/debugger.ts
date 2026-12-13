import { z } from 'zod';
import type { ExecutionContext } from './types.js';

export const DebugCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pause') }),
  z.object({ type: z.literal('resume') }),
  z.object({ type: z.literal('stepOver') }),
  z.object({ type: z.literal('setBreakpoints'), stepIds: z.array(z.string()) }),
]);
export type DebugCommand = z.infer<typeof DebugCommandSchema>;

export function parseDebugCommand(line: string): DebugCommand {
  return DebugCommandSchema.parse(JSON.parse(line));
}

function toSafeSnapshot(record: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    try {
      out[key] = JSON.parse(JSON.stringify(value));
    } catch {
      out[key] = String(value);
    }
  }
  return out;
}

export class DebugController {
  private breakpoints: Set<string>;
  private pauseRequested = false;
  private pauseOnNextStep = false;
  private pendingResume: ((mode: 'continue' | 'step' | 'abort') => void) | null = null;

  constructor(initialBreakpoints: string[] = [], startPaused = false) {
    this.breakpoints = new Set(initialBreakpoints.filter(Boolean));
    this.pauseOnNextStep = startPaused;
  }

  setBreakpoints(stepIds: string[]): void {
    this.breakpoints = new Set(stepIds.filter(Boolean));
  }

  getBreakpoints(): string[] {
    return Array.from(this.breakpoints);
  }

  requestPause(): void {
    this.pauseRequested = true;
  }

  resume(): void {
    this.pauseOnNextStep = false;
    this.pauseRequested = false;
    const resolve = this.pendingResume;
    this.pendingResume = null;
    resolve?.('continue');
  }

  stepOver(): void {
    this.pauseOnNextStep = true;
    this.pauseRequested = false;
    const resolve = this.pendingResume;
    this.pendingResume = null;
    resolve?.('step');
  }

  abort(): void {
    const resolve = this.pendingResume;
    this.pendingResume = null;
    resolve?.('abort');
  }

  handleCommand(cmd: DebugCommand): void {
    switch (cmd.type) {
      case 'pause':
        this.requestPause();
        break;
      case 'resume':
        this.resume();
        break;
      case 'stepOver':
        this.stepOver();
        break;
      case 'setBreakpoints':
        this.setBreakpoints(cmd.stepIds);
        break;
    }
  }

  async beforeStep(
    caseId: string,
    stepId: string,
    stepIndex: number,
    keyword: string,
    ctx: ExecutionContext,
  ): Promise<void> {
    let reason: 'breakpoint' | 'step' | 'pause' | null = null;
    if (this.breakpoints.has(stepId)) {
      reason = 'breakpoint';
    } else if (this.pauseOnNextStep) {
      reason = 'step';
    } else if (this.pauseRequested) {
      reason = 'pause';
    }

    if (!reason) return;

    this.pauseOnNextStep = false;
    this.pauseRequested = false;

    ctx.emit({
      type: 'debug:paused',
      timestamp: new Date().toISOString(),
      caseId,
      stepId,
      stepIndex,
      keyword,
      reason,
      variables: toSafeSnapshot(ctx.variables),
      profileVariables: toSafeSnapshot(ctx.profile.variables),
    });

    const mode = await new Promise<'continue' | 'step' | 'abort'>((resolve) => {
      if (ctx.signal?.aborted) {
        resolve('abort');
        return;
      }
      const onAbort = () => {
        this.pendingResume = null;
        resolve('abort');
      };
      ctx.signal?.addEventListener('abort', onAbort, { once: true });
      this.pendingResume = (m) => {
        ctx.signal?.removeEventListener('abort', onAbort);
        resolve(m);
      };
    });

    if (mode !== 'abort') {
      ctx.emit({
        type: 'debug:resumed',
        timestamp: new Date().toISOString(),
        caseId,
        stepId,
        mode,
      });
    }
  }
}

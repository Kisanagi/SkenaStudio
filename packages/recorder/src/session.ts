import { randomBytes } from 'node:crypto';
import {
  TestCaseSchema,
  TestObjectSchema,
  type BrowserType,
  type SelectorCandidate,
  type TestCase,
  type TestObject,
  type TestStep,
} from '@skena/schema';
import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type BrowserContext,
  type Page,
} from 'playwright-core';
import { z } from 'zod';
import { RECORDER_INJECT_SCRIPT } from './inject-script.js';
import {
  ElementSnapshotSchema,
  generateSelectors,
  suggestObjectId,
  type ElementSnapshot,
} from './selector-generator.js';

export type RecorderMode = 'record' | 'spy' | 'paused';

export interface RecordedStep {
  id: string;
  keyword: string;
  args: Record<string, unknown>;
  description: string;
  objectCandidate?: {
    suggestedId: string;
    name: string;
    selectors: SelectorCandidate[];
    frame: string | null;
  };
}

export interface SpiedElement {
  suggestedId: string;
  name: string;
  tag: string;
  selectors: SelectorCandidate[];
  frame: string | null;
}

export type RecorderEvent =
  | { type: 'status'; mode: RecorderMode; url?: string }
  | { type: 'step'; step: RecordedStep }
  | { type: 'spy'; element: SpiedElement }
  | { type: 'error'; message: string }
  | { type: 'closed' };

const MAX_RECORDED_STEPS = 500;
const MAX_SPIED_ELEMENTS = 200;
const MAX_EVENTS_PER_SECOND = 40;

export const AllowedRecordedKeywordSchema = z.enum([
  'click',
  'doubleClick',
  'setText',
  'selectOption',
  'check',
  'uncheck',
  'sendKeys',
]);

export const AllowedExtraArgsSchema = z
  .object({
    text: z.string().max(4096).optional(),
    value: z.string().max(1024).optional(),
    label: z.string().max(1024).optional(),
    index: z.number().int().min(0).optional(),
    keys: z.string().max(128).optional(),
    clear: z.boolean().optional(),
  })
  .strict()
  .default({});

export const IncomingBindingPayloadSchema = z.discriminatedUnion('kind', [
  z.object({
    token: z.string().min(16),
    kind: z.literal('action'),
    keyword: AllowedRecordedKeywordSchema,
    snapshot: ElementSnapshotSchema,
    extraArgs: AllowedExtraArgsSchema,
  }),
  z.object({
    token: z.string().min(16),
    kind: z.literal('spy'),
    snapshot: ElementSnapshotSchema,
  }),
]);

export interface RecorderStartOptions {
  url: string;
  browser?: BrowserType;
  mode?: 'record' | 'spy';
  headless?: boolean;
  onEvent?: (event: RecorderEvent) => void;
}

function getLauncher(browserType: BrowserType) {
  switch (browserType) {
    case 'chromium':
      return chromium;
    case 'firefox':
      return firefox;
    case 'webkit':
      return webkit;
  }
}

export class RecorderSession {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private pages: Page[] = [];
  private mode: RecorderMode = 'record';
  private stepCounter = 0;
  private readonly steps: RecordedStep[] = [];
  private readonly spiedElements: SpiedElement[] = [];
  private onEvent?: (event: RecorderEvent) => void;
  private sessionToken = '';
  private rateWindowSecond = 0;
  private rateWindowCount = 0;

  private allowRate(): boolean {
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec !== this.rateWindowSecond) {
      this.rateWindowSecond = nowSec;
      this.rateWindowCount = 0;
    }
    this.rateWindowCount++;
    return this.rateWindowCount <= MAX_EVENTS_PER_SECOND;
  }

  async start(options: RecorderStartOptions): Promise<Page> {
    this.onEvent = options.onEvent;
    this.mode = options.mode ?? 'record';
    this.sessionToken = randomBytes(16).toString('hex');

    const launcher = getLauncher(options.browser ?? 'chromium');
    this.browser = await launcher.launch({ headless: options.headless ?? false });
    this.context = await this.browser.newContext();

    await this.context.exposeBinding('__skenaEmit', (_source, rawPayload: unknown) => {
      if (!this.allowRate()) return;
      const parsed = IncomingBindingPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      if (parsed.data.token !== this.sessionToken) return;

      if (parsed.data.kind === 'spy') {
        if (this.spiedElements.length >= MAX_SPIED_ELEMENTS) return;
        const element = this.buildSpiedElement(parsed.data.snapshot);
        this.spiedElements.push(element);
        this.emit({ type: 'spy', element });
        return;
      }

      if (this.mode !== 'record' || this.steps.length >= MAX_RECORDED_STEPS) return;
      const step = this.buildActionStep(
        parsed.data.keyword,
        parsed.data.snapshot,
        parsed.data.extraArgs,
      );
      this.steps.push(step);
      this.emit({ type: 'step', step });
    });

    await this.context.addInitScript(
      `window.__skenaMode = ${JSON.stringify(this.mode)};\nwindow.__skenaToken = ${JSON.stringify(this.sessionToken)};\n${RECORDER_INJECT_SCRIPT}`,
    );

    const page = await this.context.newPage();
    this.pages.push(page);
    this.attachPageListeners(page);

    this.context.on('page', (newPage) => {
      if (this.pages.includes(newPage)) return;
      const tabIndex = this.pages.length;
      this.pages.push(newPage);
      if (this.mode === 'record') {
        const step: RecordedStep = {
          id: `step-${++this.stepCounter}`,
          keyword: 'switchTab',
          args: { index: tabIndex },
          description: `Switch to tab #${tabIndex}`,
        };
        this.steps.push(step);
        this.emit({ type: 'step', step });
      }
      this.attachPageListeners(newPage);
    });

    if (this.mode === 'record') {
      const openStep: RecordedStep = {
        id: `step-${++this.stepCounter}`,
        keyword: 'openBrowser',
        args: { url: options.url },
        description: `Open ${options.url}`,
      };
      this.steps.push(openStep);
      this.emit({ type: 'step', step: openStep });
    }

    await page.goto(options.url, { waitUntil: 'domcontentloaded' });
    this.emit({ type: 'status', mode: this.mode, url: options.url });

    this.browser.on('disconnected', () => {
      this.emit({ type: 'closed' });
    });

    return page;
  }

  private attachPageListeners(page: Page): void {
    page.on('close', () => {
      this.pages = this.pages.filter((p) => p !== page);
      if (this.pages.length === 0) {
        void this.stop();
      }
    });
  }

  private buildSpiedElement(snapshot: ElementSnapshot): SpiedElement {
    const selectors = generateSelectors(snapshot);
    const suggestedId = suggestObjectId(snapshot);
    return {
      suggestedId,
      name: snapshot.ariaLabel || snapshot.labelText || snapshot.text || suggestedId,
      tag: snapshot.tag,
      selectors,
      frame: snapshot.frameSelector ?? null,
    };
  }

  private buildActionStep(
    keyword: string,
    snapshot: ElementSnapshot,
    extraArgs: Record<string, unknown>,
  ): RecordedStep {
    const selectors = generateSelectors(snapshot);
    const suggestedId = suggestObjectId(snapshot);
    const label = snapshot.ariaLabel || snapshot.labelText || snapshot.text || suggestedId;

    return {
      id: `step-${++this.stepCounter}`,
      keyword,
      args: { objectId: suggestedId, ...extraArgs },
      description: `${keyword} on ${label}`,
      objectCandidate: {
        suggestedId,
        name: label,
        selectors,
        frame: snapshot.frameSelector ?? null,
      },
    };
  }

  async setMode(mode: RecorderMode): Promise<void> {
    this.mode = mode;
    for (const page of this.pages) {
      for (const frame of page.frames()) {
        try {
          await frame.evaluate((m) => {
            (globalThis as unknown as Record<string, unknown>).__skenaMode = m;
          }, mode);
        } catch {
          // Frame may have navigated or closed.
        }
      }
    }
    this.emit({ type: 'status', mode });
  }

  getSteps(): RecordedStep[] {
    return [...this.steps];
  }

  getSpiedElements(): SpiedElement[] {
    return [...this.spiedElements];
  }

  async stop(): Promise<void> {
    if (!this.browser) return;
    const browser = this.browser;
    this.browser = null;
    this.context = null;
    this.pages = [];
    await browser.close().catch(() => undefined);
    this.emit({ type: 'closed' });
  }

  private emit(event: RecorderEvent): void {
    this.onEvent?.(event);
  }
}

export function buildRecordedArtifacts(
  caseName: string,
  recordedSteps: RecordedStep[],
): { testCase: TestCase; objects: TestObject[] } {
  const objectsBySignature = new Map<string, TestObject>();
  const usedIds = new Set<string>();
  const steps: TestStep[] = [];

  for (let i = 0; i < recordedSteps.length; i++) {
    const rec = recordedSteps[i]!;
    const args = { ...rec.args };

    if (rec.objectCandidate) {
      const primary = rec.objectCandidate.selectors[0];
      const signature = `${rec.objectCandidate.frame ?? ''}::${primary?.type}:${primary?.value}`;
      let obj = objectsBySignature.get(signature);

      if (!obj) {
        let candidateId = rec.objectCandidate.suggestedId;
        let suffix = 2;
        while (usedIds.has(candidateId)) {
          candidateId = `${rec.objectCandidate.suggestedId}${suffix++}`;
        }
        usedIds.add(candidateId);

        obj = TestObjectSchema.parse({
          id: candidateId,
          name: rec.objectCandidate.name,
          selectors: rec.objectCandidate.selectors,
          frame: rec.objectCandidate.frame,
        });
        objectsBySignature.set(signature, obj);
      }

      args.objectId = obj.id;
    }

    steps.push({
      id: `step-${i + 1}`,
      keyword: rec.keyword,
      args,
      description: rec.description,
      enabled: true,
      continueOnFailure: false,
    });
  }

  const slug =
    caseName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'recorded-case';

  const testCase = TestCaseSchema.parse({
    id: `tc-${slug}`,
    name: caseName,
    description: 'Generated by Skena Recorder',
    tags: ['recorded'],
    mode: 'manual',
    steps,
  });

  return {
    testCase,
    objects: Array.from(objectsBySignature.values()),
  };
}

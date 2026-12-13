import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { resolveTestObject, type ExecutionContext } from '@skena/core';
import type { SelectorCandidate } from '@skena/schema';
import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type BrowserContext,
  type FrameLocator,
  type Locator,
  type Page,
} from 'playwright-core';
import { z } from 'zod';

const WEB_SESSION_KEY = 'web:session';
const SELF_HEAL_PROBE_TIMEOUT_MS = 2500;

export interface WebSession {
  browser: Browser;
  context: BrowserContext;
  page: Page;
  activeFrame: FrameLocator | null;
  pendingAlertAction: { action: 'accept' | 'dismiss'; promptText?: string } | null;
  tracingStarted: boolean;
  savedArtifacts?: { tracePath?: string; videoPath?: string };
}

export const CoerceBool = (defaultValue: boolean) =>
  z.preprocess((v) => {
    if (typeof v === 'string') {
      const low = v.trim().toLowerCase();
      if (low === 'true') return true;
      if (low === 'false') return false;
    }
    return v;
  }, z.boolean().default(defaultValue));

export const TargetArgsSchema = z
  .object({
    objectId: z.string().min(1).optional(),
    selector: z.string().min(1).optional(),
  })
  .refine((val) => Boolean(val.objectId || val.selector), {
    message: 'Either "objectId" or "selector" must be provided',
  });

export type TargetArgs = z.infer<typeof TargetArgsSchema>;

function getLauncher(browserType: ExecutionContext['browserType']) {
  switch (browserType) {
    case 'chromium':
      return chromium;
    case 'firefox':
      return firefox;
    case 'webkit':
      return webkit;
  }
}

export function getWebSession(ctx: ExecutionContext): WebSession {
  const session = ctx.services.get(WEB_SESSION_KEY) as WebSession | undefined;
  if (!session) {
    throw new Error('No active browser session. Call "openBrowser" first.');
  }
  return session;
}

export async function openWebSession(ctx: ExecutionContext): Promise<WebSession> {
  const existing = ctx.services.get(WEB_SESSION_KEY) as WebSession | undefined;
  if (existing) {
    return existing;
  }

  const launcher = getLauncher(ctx.browserType);
  const browser = await launcher.launch({
    headless: ctx.headless,
    executablePath: ctx.browserExecutablePath || undefined,
  });

  let videoDir: string | undefined;
  if (ctx.recordVideo) {
    videoDir = join(ctx.reportDir, 'videos');
    await mkdir(videoDir, { recursive: true });
  }

  const context = await browser.newContext(
    videoDir ? { recordVideo: { dir: videoDir } } : undefined,
  );

  let tracingStarted = false;
  if (ctx.recordTrace) {
    await context.tracing.start({ screenshots: true, snapshots: true });
    tracingStarted = true;
  }

  const page = await context.newPage();
  page.setDefaultTimeout(ctx.defaultTimeoutMs);

  const session: WebSession = {
    browser,
    context,
    page,
    activeFrame: null,
    pendingAlertAction: null,
    tracingStarted,
  };

  page.on('dialog', async (dialog) => {
    const pending = session.pendingAlertAction;
    session.pendingAlertAction = null;
    if (pending?.action === 'dismiss') {
      await dialog.dismiss();
    } else {
      await dialog.accept(pending?.promptText);
    }
  });

  ctx.services.set(WEB_SESSION_KEY, session);
  ctx.captureScreenshot = async (filePath: string) => {
    const active = ctx.services.get(WEB_SESSION_KEY) as WebSession | undefined;
    if (!active || active.page.isClosed()) {
      return false;
    }
    await active.page.screenshot({ path: filePath, fullPage: true });
    return true;
  };

  ctx.finalizeCaseArtifacts = async (caseId: string, attempt: number) => {
    const active = ctx.services.get(WEB_SESSION_KEY) as WebSession | undefined;
    if (active?.savedArtifacts) {
      return active.savedArtifacts;
    }
    if (!active) {
      return {};
    }
    const safeId = caseId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const artifacts = await flushSessionArtifacts(ctx, active, `${safeId}_attempt${attempt}`);
    active.savedArtifacts = artifacts;
    return artifacts;
  };

  ctx.cleanupHooks.push(async () => {
    await closeWebSession(ctx);
  });

  return session;
}

async function flushSessionArtifacts(
  ctx: ExecutionContext,
  session: WebSession,
  label: string,
): Promise<{ tracePath?: string; videoPath?: string }> {
  let tracePath: string | undefined;
  let videoPath: string | undefined;

  if (session.tracingStarted) {
    session.tracingStarted = false;
    const tracesDir = join(ctx.reportDir, 'traces');
    await mkdir(tracesDir, { recursive: true });
    tracePath = join(tracesDir, `${label}.zip`);
    await session.context.tracing.stop({ path: tracePath }).catch(() => {
      tracePath = undefined;
    });
  }

  const video = session.page.video();
  if (video) {
    if (!session.page.isClosed()) {
      await session.page.close().catch(() => undefined);
    }
    videoPath = await video.path().catch(() => undefined);
  }

  return { tracePath, videoPath };
}

export async function closeWebSession(ctx: ExecutionContext): Promise<void> {
  const session = ctx.services.get(WEB_SESSION_KEY) as WebSession | undefined;
  if (!session) {
    return;
  }
  if (!session.savedArtifacts && (session.tracingStarted || session.page.video())) {
    session.savedArtifacts = await flushSessionArtifacts(ctx, session, `session_${Date.now()}`);
    const saved = session.savedArtifacts;
    ctx.finalizeCaseArtifacts = async () => saved;
  }
  ctx.services.delete(WEB_SESSION_KEY);
  await session.browser.close();
}

function parseRoleSelector(value: string): { role: string; name?: string } {
  const match = /^([a-zA-Z0-9_-]+)\s*\[\s*name\s*=\s*['"](.+?)['"]\s*\]$/.exec(value.trim());
  if (match?.[1]) {
    return { role: match[1], name: match[2] };
  }
  return { role: value.trim() };
}

export function candidateToLocator(
  root: Page | FrameLocator,
  candidate: SelectorCandidate,
): Locator {
  switch (candidate.type) {
    case 'testid':
      return root.getByTestId(candidate.value);
    case 'id':
      return root.locator(`[id="${candidate.value.replace(/"/g, '\\"')}"]`);
    case 'css':
      return root.locator(candidate.value);
    case 'xpath':
      return root.locator(`xpath=${candidate.value}`);
    case 'text':
      return root.getByText(candidate.value);
    case 'label':
      return root.getByLabel(candidate.value);
    case 'placeholder':
      return root.getByPlaceholder(candidate.value);
    case 'role': {
      const { role, name } = parseRoleSelector(candidate.value);
      type AriaRole = Parameters<Page['getByRole']>[0];
      return root.getByRole(role as AriaRole, name ? { name } : undefined);
    }
  }
}

export function resolveTargetLocator(ctx: ExecutionContext, target: TargetArgs): Locator {
  const session = getWebSession(ctx);

  if (target.objectId) {
    const { object, selectors } = resolveTestObject(ctx.objects, target.objectId);
    const primary = selectors[0];
    if (!primary) {
      throw new Error(`Test Object "${target.objectId}" has no selectors`);
    }
    const root: Page | FrameLocator = object.frame
      ? session.page.frameLocator(object.frame)
      : (session.activeFrame ?? session.page);
    return candidateToLocator(root, primary);
  }

  const root: Page | FrameLocator = session.activeFrame ?? session.page;
  return root.locator(target.selector!);
}

export async function resolveTargetLocatorWithHealing(
  ctx: ExecutionContext,
  target: TargetArgs,
  timeoutMs?: number,
): Promise<Locator> {
  const session = getWebSession(ctx);

  if (!target.objectId) {
    const root: Page | FrameLocator = session.activeFrame ?? session.page;
    return root.locator(target.selector!);
  }

  const { object, selectors } = resolveTestObject(ctx.objects, target.objectId);
  const primary = selectors[0];
  if (!primary) {
    throw new Error(`Test Object "${target.objectId}" has no selectors`);
  }

  const root: Page | FrameLocator = object.frame
    ? session.page.frameLocator(object.frame)
    : (session.activeFrame ?? session.page);

  const primaryLocator = candidateToLocator(root, primary);
  if (!ctx.selfHealing || selectors.length <= 1) {
    return primaryLocator;
  }

  const probeTimeout = Math.min(timeoutMs ?? ctx.defaultTimeoutMs, SELF_HEAL_PROBE_TIMEOUT_MS);
  try {
    await primaryLocator.first().waitFor({ state: 'attached', timeout: probeTimeout });
    return primaryLocator;
  } catch {
    // Primary selector failed; try fallback candidates in descending score order.
  }

  for (const fallback of selectors.slice(1)) {
    const fallbackLocator = candidateToLocator(root, fallback);
    try {
      await fallbackLocator.first().waitFor({ state: 'attached', timeout: probeTimeout });
      const timestamp = new Date().toISOString();
      ctx.healedSelectors.push({
        objectId: object.id,
        originalSelector: primary,
        healedSelector: fallback,
        timestamp,
      });
      ctx.emit({
        type: 'step:healed',
        timestamp,
        objectId: object.id,
        originalType: primary.type,
        originalValue: primary.value,
        healedType: fallback.type,
        healedValue: fallback.value,
      });
      ctx.log(
        'warn',
        `[Self-Heal] Object "${object.id}": ${primary.type}="${primary.value}" failed -> healed with ${fallback.type}="${fallback.value}"`,
      );
      return fallbackLocator;
    } catch {
      // Try next fallback candidate.
    }
  }

  return primaryLocator;
}

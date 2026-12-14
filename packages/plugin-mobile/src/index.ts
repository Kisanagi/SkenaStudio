import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import {
  defineKeyword,
  resolveTestObject,
  type ExecutionContext,
  type KeywordDefinition,
  type KeywordRegistry,
} from '@skena/core';
import type { SelectorCandidate } from '@skena/schema';
import { z } from 'zod';
import { AppiumClient, type AppiumLocatorStrategy } from './appium-client.js';

export * from './appium-client.js';
export * from './device-manager.js';
export * from './metadata.js';
export * from './mobile-inspector.js';

const MOBILE_SESSION_KEY = 'mobile:session';

const MobileTargetSchema = z
  .object({
    objectId: z.string().min(1).optional(),
    using: z
      .enum([
        'accessibility id',
        'id',
        'xpath',
        'class name',
        '-android uiautomator',
        '-ios predicate string',
      ])
      .optional(),
    value: z.string().min(1).optional(),
  })
  .refine((v) => Boolean(v.objectId || (v.using && v.value)), {
    message: 'Provide either "objectId" or both "using" and "value"',
  });

function getMobileClient(ctx: ExecutionContext): AppiumClient {
  const client = ctx.services.get(MOBILE_SESSION_KEY) as AppiumClient | undefined;
  if (!client) {
    throw new Error('No active mobile session. Call "startApplication" first.');
  }
  return client;
}

function candidateToAppiumLocator(candidate: SelectorCandidate): {
  using: AppiumLocatorStrategy;
  value: string;
} {
  switch (candidate.type) {
    case 'label':
    case 'testid':
      return { using: 'accessibility id', value: candidate.value };
    case 'id':
      return { using: 'id', value: candidate.value };
    case 'xpath':
      return { using: 'xpath', value: candidate.value };
    case 'text':
      return {
        using: 'xpath',
        value: `//*[@text="${candidate.value}" or @label="${candidate.value}"]`,
      };
    default:
      return { using: 'xpath', value: candidate.value };
  }
}

async function resolveMobileElement(
  ctx: ExecutionContext,
  target: z.infer<typeof MobileTargetSchema>,
): Promise<string> {
  const client = getMobileClient(ctx);
  if (target.using && target.value) {
    return client.findElement(target.using, target.value);
  }
  const { selectors } = resolveTestObject(ctx.objects, target.objectId!);
  let lastError: unknown;
  for (const cand of selectors) {
    const loc = candidateToAppiumLocator(cand);
    try {
      return await client.findElement(loc.using, loc.value);
    } catch (err) {
      lastError = err;
      if (!ctx.selfHealing) break;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`Mobile object "${target.objectId}" not found`);
}

export const mobileKeywords: Array<KeywordDefinition<unknown>> = [
  defineKeyword({
    name: 'startApplication',
    category: 'action',
    description: 'Start a mobile app session via Appium (Android/iOS)',
    argsSchema: z.object({
      serverUrl: z.string().url().default('http://127.0.0.1:4723'),
      platformName: z.enum(['Android', 'iOS']).default('Android'),
      deviceName: z.string().min(1).default('Android Emulator'),
      automationName: z.string().optional(),
      app: z.string().optional(),
      appPackage: z.string().optional(),
      appActivity: z.string().optional(),
      bundleId: z.string().optional(),
      platformVersion: z.string().optional(),
      udid: z.string().optional(),
      xcodeOrgId: z.string().optional(),
      xcodeSigningId: z.string().optional(),
    }),
    execute: async (ctx, args) => {
      const client = new AppiumClient(args.serverUrl);
      const sessionId = await client.createSession({
        platformName: args.platformName,
        deviceName: args.deviceName,
        automationName: args.automationName,
        app: args.app,
        appPackage: args.appPackage,
        appActivity: args.appActivity,
        bundleId: args.bundleId,
        platformVersion: args.platformVersion,
        udid: args.udid,
        xcodeOrgId: args.xcodeOrgId,
        xcodeSigningId: args.xcodeSigningId,
      });
      ctx.services.set(MOBILE_SESSION_KEY, client);
      ctx.captureScreenshot = async (filePath) => {
        const b64 = await client.takeScreenshotBase64();
        if (!b64) return false;
        await writeFile(filePath, Buffer.from(b64, 'base64'));
        return true;
      };
      ctx.cleanupHooks.push(async () => {
        ctx.services.delete(MOBILE_SESSION_KEY);
        await client.deleteSession();
      });
      return { status: 'passed', message: `Appium session ${sessionId} started` };
    },
  }),

  defineKeyword({
    name: 'tap',
    category: 'action',
    description: 'Tap a mobile UI element',
    argsSchema: MobileTargetSchema,
    execute: async (ctx, args) => {
      const client = getMobileClient(ctx);
      const elId = await resolveMobileElement(ctx, args);
      await client.clickElement(elId);
      return { status: 'passed' };
    },
  }),

  defineKeyword({
    name: 'mobileSetText',
    category: 'action',
    description: 'Enter text into a mobile input element',
    argsSchema: MobileTargetSchema.and(z.object({ text: z.string() })),
    execute: async (ctx, args) => {
      const client = getMobileClient(ctx);
      const elId = await resolveMobileElement(ctx, args);
      await client.setElementText(elId, args.text);
      return { status: 'passed' };
    },
  }),

  defineKeyword({
    name: 'swipe',
    category: 'action',
    description: 'Perform a touch swipe gesture between two screen coordinates',
    argsSchema: z.object({
      startX: z.coerce.number(),
      startY: z.coerce.number(),
      endX: z.coerce.number(),
      endY: z.coerce.number(),
      durationMs: z.coerce.number().int().positive().default(350),
    }),
    execute: async (ctx, args) => {
      const client = getMobileClient(ctx);
      await client.swipe(args.startX, args.startY, args.endX, args.endY, args.durationMs);
      return { status: 'passed' };
    },
  }),

  defineKeyword({
    name: 'pressBack',
    category: 'action',
    description: 'Press the device Back button',
    argsSchema: z.object({}),
    execute: async (ctx) => {
      const client = getMobileClient(ctx);
      await client.pressBack();
      return { status: 'passed' };
    },
  }),

  defineKeyword({
    name: 'mobileVerifyText',
    category: 'verification',
    description: 'Verify text of a mobile UI element',
    argsSchema: MobileTargetSchema.and(
      z.object({
        expected: z.string(),
        exact: z.boolean().default(true),
      }),
    ),
    execute: async (ctx, args) => {
      const client = getMobileClient(ctx);
      const elId = await resolveMobileElement(ctx, args);
      const actual = (await client.getElementText(elId)).trim();
      const matched = args.exact ? actual === args.expected : actual.includes(args.expected);
      if (!matched) {
        return {
          status: 'failed',
          message: `Expected mobile text "${args.expected}", got "${actual}"`,
        };
      }
      return { status: 'passed', message: `Verified "${actual}"` };
    },
  }),

  defineKeyword({
    name: 'mobileVerifyElementVisible',
    category: 'verification',
    description: 'Verify a mobile UI element is displayed',
    argsSchema: MobileTargetSchema,
    execute: async (ctx, args) => {
      const client = getMobileClient(ctx);
      const elId = await resolveMobileElement(ctx, args);
      const visible = await client.isElementDisplayed(elId);
      if (!visible) {
        return { status: 'failed', message: 'Mobile element is not displayed' };
      }
      return { status: 'passed' };
    },
  }),

  defineKeyword({
    name: 'mobileTakeScreenshot',
    category: 'utility',
    description: 'Capture screenshot of the mobile device screen',
    argsSchema: z.object({
      fileName: z.string().min(1).optional(),
    }),
    execute: async (ctx, args) => {
      const client = getMobileClient(ctx);
      const b64 = await client.takeScreenshotBase64();
      const dir = join(ctx.reportDir, 'screenshots');
      await mkdir(dir, { recursive: true });
      const safeBase = basename((args.fileName ?? '').trim()).replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileName =
        safeBase && safeBase !== '.' && safeBase !== '..' ? safeBase : `mobile_${Date.now()}.png`;
      const filePath = join(dir, fileName);
      await writeFile(filePath, Buffer.from(b64, 'base64'));
      return { status: 'passed', message: `Saved mobile screenshot to ${filePath}` };
    },
  }),

  defineKeyword({
    name: 'closeApplication',
    category: 'action',
    description: 'Close the active Appium mobile session',
    argsSchema: z.object({}),
    execute: async (ctx) => {
      const client = ctx.services.get(MOBILE_SESSION_KEY) as AppiumClient | undefined;
      if (client) {
        ctx.services.delete(MOBILE_SESSION_KEY);
        await client.deleteSession();
      }
      return { status: 'passed' };
    },
  }),
];

export function registerMobilePlugin(registry: KeywordRegistry): void {
  registry.registerAll(mobileKeywords);
}

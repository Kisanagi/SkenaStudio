import { mkdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { defineKeyword, type KeywordDefinition } from '@skena/core';
import { z } from 'zod';
import { CoerceBool, getWebSession } from '../session.js';

function resolveSafeScreenshotFile(rawName?: string): string {
  const base = basename((rawName ?? '').trim()).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!base || base === '.' || base === '..') {
    return `screenshot_${Date.now()}.png`;
  }
  return base;
}

export const utilityKeywords: Array<KeywordDefinition<unknown>> = [
  defineKeyword({
    name: 'takeScreenshot',
    category: 'utility',
    description: 'Capture a screenshot of the current page',
    argsSchema: z.object({
      fileName: z.string().min(1).optional(),
      fullPage: CoerceBool(true),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      const dir = join(ctx.reportDir, 'screenshots');
      await mkdir(dir, { recursive: true });
      const filePath = join(dir, resolveSafeScreenshotFile(args.fileName));
      await session.page.screenshot({ path: filePath, fullPage: args.fullPage });
      return { status: 'passed', message: `Saved screenshot to ${filePath}`, data: { filePath } };
    },
  }),
  defineKeyword({
    name: 'delay',
    category: 'utility',
    description: 'Wait for a fixed number of milliseconds',
    argsSchema: z.object({
      ms: z.coerce.number().int().min(0),
    }),
    execute: async (_ctx, args) => {
      await new Promise((resolve) => setTimeout(resolve, args.ms));
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'executeJS',
    category: 'utility',
    description: 'Execute a JavaScript expression in the page context',
    argsSchema: z.object({
      script: z.string().min(1),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      const data: unknown = await session.page.evaluate((code) => {
        return new Function(code)();
      }, args.script);
      return { status: 'passed', data };
    },
  }),
  defineKeyword({
    name: 'switchFrame',
    category: 'utility',
    description: 'Switch active frame locator (pass null to return to main frame)',
    argsSchema: z.object({
      selector: z.string().min(1).nullable(),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      session.activeFrame = args.selector ? session.page.frameLocator(args.selector) : null;
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'switchTab',
    category: 'utility',
    description: 'Switch active browser tab by 0-based index',
    argsSchema: z.object({
      index: z.coerce.number().int().min(0),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      if (session.context.pages().length <= args.index) {
        await session.context
          .waitForEvent('page', { timeout: Math.min(ctx.defaultTimeoutMs, 5000) })
          .catch(() => undefined);
      }
      const pages = session.context.pages();
      const target = pages[args.index];
      if (!target) {
        throw new Error(`Tab index ${args.index} out of range (${pages.length} tabs open)`);
      }
      await target.waitForLoadState('domcontentloaded').catch(() => undefined);
      session.page = target;
      session.activeFrame = null;
      await target.bringToFront();
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'handleAlert',
    category: 'utility',
    description: 'Configure how the next browser dialog (alert/confirm/prompt) is handled',
    argsSchema: z.object({
      action: z.enum(['accept', 'dismiss']).default('accept'),
      promptText: z.string().optional(),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      session.pendingAlertAction = { action: args.action, promptText: args.promptText };
      return { status: 'passed' };
    },
  }),
];

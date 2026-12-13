import { defineKeyword, type KeywordDefinition } from '@skena/core';
import { z } from 'zod';
import { closeWebSession, getWebSession, openWebSession } from '../session.js';

export const navigationKeywords: Array<KeywordDefinition<unknown>> = [
  defineKeyword({
    name: 'openBrowser',
    category: 'navigation',
    description: 'Launch browser and optionally navigate to a URL',
    argsSchema: z.object({
      url: z.string().url().optional(),
    }),
    execute: async (ctx, args) => {
      const session = await openWebSession(ctx);
      if (args.url) {
        await session.page.goto(args.url, { waitUntil: 'domcontentloaded' });
      }
      return { status: 'passed', message: args.url ? `Opened ${args.url}` : 'Browser opened' };
    },
  }),
  defineKeyword({
    name: 'navigateTo',
    category: 'navigation',
    description: 'Navigate active page to a URL',
    argsSchema: z.object({
      url: z.string().url(),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      await session.page.goto(args.url, { waitUntil: 'domcontentloaded' });
      return { status: 'passed', message: `Navigated to ${args.url}` };
    },
  }),
  defineKeyword({
    name: 'closeBrowser',
    category: 'navigation',
    description: 'Close the active browser session',
    argsSchema: z.object({}),
    execute: async (ctx) => {
      await closeWebSession(ctx);
      return { status: 'passed', message: 'Browser closed' };
    },
  }),
  defineKeyword({
    name: 'refresh',
    category: 'navigation',
    description: 'Reload the current page',
    argsSchema: z.object({}),
    execute: async (ctx) => {
      const session = getWebSession(ctx);
      await session.page.reload({ waitUntil: 'domcontentloaded' });
      return { status: 'passed', message: 'Page refreshed' };
    },
  }),
  defineKeyword({
    name: 'back',
    category: 'navigation',
    description: 'Navigate back in browser history',
    argsSchema: z.object({}),
    execute: async (ctx) => {
      const session = getWebSession(ctx);
      await session.page.goBack({ waitUntil: 'domcontentloaded' });
      return { status: 'passed', message: 'Navigated back' };
    },
  }),
];

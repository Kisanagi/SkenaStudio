import { defineKeyword, type KeywordDefinition } from '@skena/core';
import { z } from 'zod';
import {
  CoerceBool,
  getWebSession,
  resolveTargetLocatorWithHealing,
  TargetArgsSchema,
} from '../session.js';

export const verificationKeywords: Array<KeywordDefinition<unknown>> = [
  defineKeyword({
    name: 'verifyElementPresent',
    category: 'verification',
    description: 'Verify an element exists in the DOM',
    argsSchema: TargetArgsSchema.and(
      z.object({
        timeoutMs: z.coerce.number().int().positive().optional(),
      }),
    ),
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args);
      await locator.waitFor({ state: 'attached', timeout: args.timeoutMs ?? ctx.defaultTimeoutMs });
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'verifyElementVisible',
    category: 'verification',
    description: 'Verify an element is visible',
    argsSchema: TargetArgsSchema.and(
      z.object({
        timeoutMs: z.coerce.number().int().positive().optional(),
      }),
    ),
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, {
        requireVisible: true,
        timeoutMs: args.timeoutMs,
      });
      await locator.waitFor({ state: 'visible', timeout: args.timeoutMs ?? ctx.defaultTimeoutMs });
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'verifyText',
    category: 'verification',
    description: 'Verify the text content of an element matches expected text',
    argsSchema: TargetArgsSchema.and(
      z.object({
        expected: z.string(),
        exact: CoerceBool(true),
        timeoutMs: z.coerce.number().int().positive().optional(),
      }),
    ),
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, {
        requireVisible: true,
        timeoutMs: args.timeoutMs,
      });
      await locator.waitFor({ state: 'visible', timeout: args.timeoutMs ?? ctx.defaultTimeoutMs });
      const actual = (await locator.innerText()).trim();
      const matched = args.exact ? actual === args.expected : actual.includes(args.expected);
      if (!matched) {
        return {
          status: 'failed',
          message: `Expected text "${args.expected}", but got "${actual}"`,
        };
      }
      return { status: 'passed', message: `Verified text "${actual}"` };
    },
  }),
  defineKeyword({
    name: 'verifyUrl',
    category: 'verification',
    description: 'Verify current page URL matches expected value',
    argsSchema: z.object({
      expected: z.string().min(1),
      contains: CoerceBool(false),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      const currentUrl = session.page.url();
      const matched = args.contains
        ? currentUrl.includes(args.expected)
        : currentUrl === args.expected;
      if (!matched) {
        return {
          status: 'failed',
          message: `Expected URL "${args.expected}", but got "${currentUrl}"`,
        };
      }
      return { status: 'passed', message: `Verified URL "${currentUrl}"` };
    },
  }),
  defineKeyword({
    name: 'verifyAttribute',
    category: 'verification',
    description: 'Verify an element attribute equals expected value',
    argsSchema: TargetArgsSchema.and(
      z.object({
        attribute: z.string().min(1),
        expected: z.string(),
      }),
    ),
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args);
      const actual = await locator.getAttribute(args.attribute);
      if (actual !== args.expected) {
        return {
          status: 'failed',
          message: `Expected attribute "${args.attribute}" to be "${args.expected}", got "${String(actual)}"`,
        };
      }
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'waitForElementVisible',
    category: 'verification',
    description: 'Wait until an element becomes visible',
    argsSchema: TargetArgsSchema.and(
      z.object({
        timeoutMs: z.coerce.number().int().positive().optional(),
      }),
    ),
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, {
        requireVisible: true,
        timeoutMs: args.timeoutMs,
      });
      await locator.waitFor({ state: 'visible', timeout: args.timeoutMs ?? ctx.defaultTimeoutMs });
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'waitForElementPresent',
    category: 'verification',
    description: 'Wait until an element is attached in DOM',
    argsSchema: TargetArgsSchema.and(
      z.object({
        timeoutMs: z.coerce.number().int().positive().optional(),
      }),
    ),
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args);
      await locator.waitFor({ state: 'attached', timeout: args.timeoutMs ?? ctx.defaultTimeoutMs });
      return { status: 'passed' };
    },
  }),
];

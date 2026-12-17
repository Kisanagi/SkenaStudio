import { resolve } from 'node:path';
import { defineKeyword, type KeywordDefinition } from '@skena/core';
import { z } from 'zod';
import { CoerceBool, resolveTargetLocatorWithHealing, TargetArgsSchema } from '../session.js';

function resolveProjectUploadPath(projectDir: string, rawPath: string): string {
  const root = resolve(projectDir);
  const full = resolve(root, rawPath);
  if (full !== root && !full.startsWith(`${root}\\`) && !full.startsWith(`${root}/`)) {
    throw new Error(`uploadFile filePath "${rawPath}" escapes project directory`);
  }
  return full;
}

export const actionKeywords: Array<KeywordDefinition<unknown>> = [
  defineKeyword({
    name: 'click',
    category: 'action',
    description: 'Click an element',
    argsSchema: TargetArgsSchema,
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, { requireVisible: true });
      await locator.click();
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'doubleClick',
    category: 'action',
    description: 'Double-click an element',
    argsSchema: TargetArgsSchema,
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, { requireVisible: true });
      await locator.dblclick();
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'setText',
    category: 'action',
    description: 'Fill text into an input element',
    argsSchema: TargetArgsSchema.and(
      z.object({
        text: z.string(),
        clear: CoerceBool(true),
      }),
    ),
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, { requireVisible: true });
      if (args.clear) {
        await locator.fill(args.text);
      } else {
        await locator.pressSequentially(args.text);
      }
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'sendKeys',
    category: 'action',
    description: 'Press a keyboard key on an element',
    argsSchema: TargetArgsSchema.and(
      z.object({
        keys: z.string().min(1),
      }),
    ),
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, { requireVisible: true });
      await locator.press(args.keys);
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'selectOption',
    category: 'action',
    description: 'Select an option in a <select> element',
    argsSchema: TargetArgsSchema.and(
      z.object({
        value: z.string().optional(),
        label: z.string().optional(),
        index: z.coerce.number().int().min(0).optional(),
      }),
    ),
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, { requireVisible: true });
      if (args.value !== undefined) {
        await locator.selectOption({ value: args.value });
      } else if (args.label !== undefined) {
        await locator.selectOption({ label: args.label });
      } else if (args.index !== undefined) {
        await locator.selectOption({ index: args.index });
      } else {
        throw new Error('selectOption requires one of "value", "label", or "index"');
      }
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'check',
    category: 'action',
    description: 'Check a checkbox or radio button',
    argsSchema: TargetArgsSchema,
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, { requireVisible: true });
      await locator.check();
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'uncheck',
    category: 'action',
    description: 'Uncheck a checkbox',
    argsSchema: TargetArgsSchema,
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, { requireVisible: true });
      await locator.uncheck();
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'hover',
    category: 'action',
    description: 'Hover pointer over an element',
    argsSchema: TargetArgsSchema,
    execute: async (ctx, args) => {
      const locator = await resolveTargetLocatorWithHealing(ctx, args, { requireVisible: true });
      await locator.hover();
      return { status: 'passed' };
    },
  }),
  defineKeyword({
    name: 'uploadFile',
    category: 'action',
    description: 'Upload a file to an <input type="file"> element',
    argsSchema: TargetArgsSchema.and(
      z.object({
        filePath: z.string().min(1),
      }),
    ),
    execute: async (ctx, args) => {
      const safePath = resolveProjectUploadPath(ctx.projectDir, args.filePath);
      const locator = await resolveTargetLocatorWithHealing(ctx, args);
      await locator.setInputFiles(safePath);
      return { status: 'passed' };
    },
  }),
];

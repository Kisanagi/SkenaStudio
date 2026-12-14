import {
  defineKeyword,
  resolveTestObject,
  type ExecutionContext,
  type KeywordDefinition,
  type KeywordRegistry,
} from '@skena/core';
import { z } from 'zod';
import { createDesktopAgent, type DesktopAgentBridge } from './platform-agent.js';
import type { DesktopUiNode } from './sidecar-client.js';

export * from './linux-bridge.js';
export * from './macos-bridge.js';
export * from './metadata.js';
export * from './platform-agent.js';
export * from './sidecar-client.js';

const DESKTOP_SESSION_KEY = 'desktop:session';

const DesktopTargetSchema = z
  .object({
    objectId: z.string().min(1).optional(),
    automationId: z.string().optional(),
    name: z.string().optional(),
    controlType: z.string().optional(),
  })
  .refine((v) => Boolean(v.objectId || v.automationId || v.name || v.controlType), {
    message: 'Provide "objectId" or at least one of "automationId", "name", "controlType"',
  });

function getDesktopClient(ctx: ExecutionContext): DesktopAgentBridge {
  const client = ctx.services.get(DESKTOP_SESSION_KEY) as DesktopAgentBridge | undefined;
  if (!client) {
    throw new Error(
      'No active desktop session. Call "launchWindowsApp" / "launchDesktopApp" or "attachWindowsApp" first.',
    );
  }
  return client;
}

function ensureDesktopClient(ctx: ExecutionContext): DesktopAgentBridge {
  const existing = ctx.services.get(DESKTOP_SESSION_KEY) as DesktopAgentBridge | undefined;
  if (existing) return existing;
  const client = createDesktopAgent();
  client.start();
  ctx.services.set(DESKTOP_SESSION_KEY, client);
  ctx.cleanupHooks.push(async () => {
    ctx.services.delete(DESKTOP_SESSION_KEY);
    await client.stop();
  });
  return client;
}

function resolveDesktopTarget(
  ctx: ExecutionContext,
  target: z.infer<typeof DesktopTargetSchema>,
): { automationId?: string; name?: string; controlType?: string } {
  if (!target.objectId) {
    return {
      automationId: target.automationId,
      name: target.name,
      controlType: target.controlType,
    };
  }

  const { selectors } = resolveTestObject(ctx.objects, target.objectId);
  const primary = selectors[0];
  if (!primary) {
    throw new Error(`Desktop Test Object "${target.objectId}" has no selectors`);
  }
  if (primary.type === 'id' || primary.type === 'testid') {
    return { automationId: primary.value };
  }
  return { name: primary.value };
}

export const desktopKeywords: Array<KeywordDefinition<unknown>> = [
  defineKeyword({
    name: 'launchWindowsApp',
    category: 'action',
    description: 'Launch a native Windows desktop application via UI Automation sidecar',
    argsSchema: z.object({
      appPath: z.string().min(1),
      arguments: z.string().optional(),
      windowTitleContains: z.string().optional(),
      timeoutMs: z.coerce.number().int().positive().default(10000),
    }),
    execute: async (ctx, args) => {
      const client = ensureDesktopClient(ctx);
      const win = await client.send<DesktopUiNode>('launch', args, args.timeoutMs + 3000);
      return { status: 'passed', message: `Launched "${win.name}" (PID ${win.pid})`, data: win };
    },
  }),

  defineKeyword({
    name: 'attachWindowsApp',
    category: 'action',
    description: 'Attach to an already running Windows desktop application window',
    argsSchema: z.object({
      windowTitleContains: z.string().optional(),
      pid: z.coerce.number().int().positive().optional(),
      timeoutMs: z.coerce.number().int().positive().default(5000),
    }),
    execute: async (ctx, args) => {
      const client = ensureDesktopClient(ctx);
      const win = await client.send<DesktopUiNode>('attach', args, args.timeoutMs + 3000);
      return { status: 'passed', message: `Attached to "${win.name}" (PID ${win.pid})`, data: win };
    },
  }),

  defineKeyword({
    name: 'desktopClick',
    category: 'action',
    description: 'Click or invoke a native Windows UI Automation control',
    argsSchema: DesktopTargetSchema,
    execute: async (ctx, args) => {
      const client = getDesktopClient(ctx);
      const target = resolveDesktopTarget(ctx, args);
      await client.send('click', target);
      return { status: 'passed' };
    },
  }),

  defineKeyword({
    name: 'desktopSetText',
    category: 'action',
    description: 'Enter text into a native Windows UI Automation control',
    argsSchema: DesktopTargetSchema.and(z.object({ text: z.string() })),
    execute: async (ctx, args) => {
      const client = getDesktopClient(ctx);
      const target = resolveDesktopTarget(ctx, args);
      await client.send('setText', { ...target, text: args.text });
      return { status: 'passed' };
    },
  }),

  defineKeyword({
    name: 'desktopVerifyText',
    category: 'verification',
    description: 'Verify text of a native Windows UI Automation control',
    argsSchema: DesktopTargetSchema.and(
      z.object({
        expected: z.string(),
        exact: z.boolean().default(false),
      }),
    ),
    execute: async (ctx, args) => {
      const client = getDesktopClient(ctx);
      const target = resolveDesktopTarget(ctx, args);
      const res = await client.send<{ text: string }>('getText', target);
      const actual = (res.text ?? '').trim();
      const matched = args.exact ? actual === args.expected : actual.includes(args.expected);
      if (!matched) {
        return {
          status: 'failed',
          message: `Expected desktop text "${args.expected}", got "${actual}"`,
        };
      }
      return { status: 'passed', message: `Verified "${actual}"` };
    },
  }),

  defineKeyword({
    name: 'desktopInspectTree',
    category: 'utility',
    description: 'Inspect the UI Automation element tree of the active Windows application',
    argsSchema: z.object({
      maxNodes: z.coerce.number().int().positive().default(100),
    }),
    execute: async (ctx, args) => {
      const client = getDesktopClient(ctx);
      const nodes = await client.send<DesktopUiNode[]>('inspect', { maxNodes: args.maxNodes });
      return { status: 'passed', message: `Inspected ${nodes.length} UIA node(s)`, data: nodes };
    },
  }),

  defineKeyword({
    name: 'closeWindowsApp',
    category: 'action',
    description: 'Close the active desktop application and platform agent',
    argsSchema: z.object({}),
    execute: async (ctx) => {
      const client = ctx.services.get(DESKTOP_SESSION_KEY) as DesktopAgentBridge | undefined;
      if (client) {
        ctx.services.delete(DESKTOP_SESSION_KEY);
        await client.stop();
      }
      return { status: 'passed', message: 'Closed desktop app' };
    },
  }),

  defineKeyword({
    name: 'launchDesktopApp',
    category: 'action',
    description: 'Launch a native desktop app (Windows UIA, macOS Accessibility, Linux AT-SPI2)',
    argsSchema: z.object({
      appPath: z.string().min(1),
      arguments: z.string().optional(),
      windowTitleContains: z.string().optional(),
      timeoutMs: z.coerce.number().int().positive().default(10000),
    }),
    execute: async (ctx, args) => {
      const client = ensureDesktopClient(ctx);
      const win = await client.send<DesktopUiNode>('launch', args, args.timeoutMs + 3000);
      return {
        status: 'passed',
        message: `Launched "${win.name}" on ${client.platform} (PID ${win.pid})`,
        data: win,
      };
    },
  }),

  defineKeyword({
    name: 'attachDesktopApp',
    category: 'action',
    description: 'Attach to a running native desktop app (Windows/macOS/Linux)',
    argsSchema: z.object({
      windowTitleContains: z.string().optional(),
      pid: z.coerce.number().int().positive().optional(),
      timeoutMs: z.coerce.number().int().positive().default(5000),
    }),
    execute: async (ctx, args) => {
      const client = ensureDesktopClient(ctx);
      const win = await client.send<DesktopUiNode>('attach', args, args.timeoutMs + 3000);
      return {
        status: 'passed',
        message: `Attached to "${win.name}" on ${client.platform} (PID ${win.pid})`,
        data: win,
      };
    },
  }),
];

export function registerDesktopPlugin(registry: KeywordRegistry): void {
  registry.registerAll(desktopKeywords);
}

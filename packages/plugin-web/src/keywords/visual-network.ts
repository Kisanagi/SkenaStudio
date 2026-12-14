import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defineKeyword, type KeywordDefinition } from '@skena/core';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { z } from 'zod';
import { CoerceBool, getWebSession, resolveTargetLocatorWithHealing } from '../session.js';

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function padPngToSize(img: PNG, targetWidth: number, targetHeight: number): PNG {
  if (img.width === targetWidth && img.height === targetHeight) return img;
  const padded = new PNG({ width: targetWidth, height: targetHeight });
  padded.data.fill(255);
  PNG.bitblt(img, padded, 0, 0, img.width, img.height, 0, 0);
  return padded;
}

export const visualAndNetworkKeywords: Array<KeywordDefinition<unknown>> = [
  defineKeyword({
    name: 'verifyVisualSnapshot',
    category: 'verification',
    description:
      'Capture screenshot and compare pixel-by-pixel against baseline in "Visual Baselines/<name>.png"',
    argsSchema: z.object({
      name: z.string().min(1),
      objectId: z.string().min(1).optional(),
      selector: z.string().min(1).optional(),
      fullPage: CoerceBool(false),
      threshold: z.coerce.number().min(0).max(1).default(0.01),
      pixelThreshold: z.coerce.number().min(0).max(1).default(0.1),
      updateBaseline: CoerceBool(false),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      const safeName = sanitizeFileName(args.name);
      const baselinesDir = join(ctx.projectDir, 'Visual Baselines');
      const visualReportDir = join(ctx.reportDir, 'visual');
      await Promise.all([
        mkdir(baselinesDir, { recursive: true }),
        mkdir(visualReportDir, { recursive: true }),
      ]);

      const baselinePath = join(baselinesDir, `${safeName}.png`);
      const actualPath = join(visualReportDir, `${safeName}-actual.png`);
      const diffPath = join(visualReportDir, `${safeName}-diff.png`);

      let actualBuf: Buffer;
      if (args.objectId || args.selector) {
        const locator = await resolveTargetLocatorWithHealing(ctx, {
          objectId: args.objectId,
          selector: args.selector,
        });
        actualBuf = await locator.screenshot({ path: actualPath });
      } else {
        actualBuf = await session.page.screenshot({ path: actualPath, fullPage: args.fullPage });
      }

      if (!existsSync(baselinePath) || args.updateBaseline) {
        await writeFile(baselinePath, actualBuf);
        const parsed = PNG.sync.read(actualBuf);
        const totalPixels = parsed.width * parsed.height;
        ctx.visualDiffs = ctx.visualDiffs ?? [];
        ctx.visualDiffs.push({
          name: args.name,
          baselinePath,
          actualPath,
          mismatchPixels: 0,
          totalPixels,
          mismatchRatio: 0,
          threshold: args.threshold,
          passed: true,
          isNewBaseline: true,
        });
        return {
          status: 'passed',
          message: `Visual baseline "${args.name}" saved (${parsed.width}x${parsed.height})`,
        };
      }

      const baselineImg = PNG.sync.read(await readFile(baselinePath));
      const actualImg = PNG.sync.read(actualBuf);
      const width = Math.max(baselineImg.width, actualImg.width);
      const height = Math.max(baselineImg.height, actualImg.height);
      const basePadded = padPngToSize(baselineImg, width, height);
      const actualPadded = padPngToSize(actualImg, width, height);
      const diffPng = new PNG({ width, height });

      const mismatchPixels = pixelmatch(
        basePadded.data,
        actualPadded.data,
        diffPng.data,
        width,
        height,
        { threshold: args.pixelThreshold },
      );
      const totalPixels = width * height;
      const mismatchRatio = totalPixels > 0 ? mismatchPixels / totalPixels : 0;
      const passed = mismatchRatio <= args.threshold;

      await writeFile(diffPath, PNG.sync.write(diffPng));

      ctx.visualDiffs = ctx.visualDiffs ?? [];
      ctx.visualDiffs.push({
        name: args.name,
        baselinePath,
        actualPath,
        diffPath,
        mismatchPixels,
        totalPixels,
        mismatchRatio,
        threshold: args.threshold,
        passed,
        isNewBaseline: false,
      });

      const pct = (mismatchRatio * 100).toFixed(3);
      const maxPct = (args.threshold * 100).toFixed(3);
      if (!passed) {
        return {
          status: 'failed',
          message: `Visual snapshot "${args.name}" mismatch ${pct}% (${mismatchPixels}/${totalPixels} px) exceeds threshold ${maxPct}%`,
        };
      }
      return {
        status: 'passed',
        message: `Visual snapshot "${args.name}" matched (diff ${pct}% <= ${maxPct}%)`,
      };
    },
  }),

  defineKeyword({
    name: 'mockNetwork',
    category: 'utility',
    description: 'Intercept matching browser network requests and fulfill with a mock response',
    argsSchema: z.object({
      urlPattern: z.string().min(1),
      status: z.coerce.number().int().min(100).max(599).default(200),
      body: z.unknown().optional(),
      contentType: z.string().default('application/json'),
      headers: z.record(z.string()).optional(),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      const serializedBody =
        args.body === undefined
          ? ''
          : typeof args.body === 'string'
            ? args.body
            : JSON.stringify(args.body);

      await session.page.route(args.urlPattern, async (route) => {
        await route.fulfill({
          status: args.status,
          contentType: args.contentType,
          headers: args.headers,
          body: serializedBody,
        });
      });

      return {
        status: 'passed',
        message: `Mocked network "${args.urlPattern}" -> HTTP ${args.status}`,
      };
    },
  }),

  defineKeyword({
    name: 'clearNetworkMocks',
    category: 'utility',
    description: 'Clear active network request mocks registered by mockNetwork',
    argsSchema: z.object({
      urlPattern: z.string().min(1).optional(),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      if (args.urlPattern) {
        await session.page.unroute(args.urlPattern);
      } else {
        await session.page.unrouteAll({ behavior: 'ignoreErrors' });
      }
      return { status: 'passed', message: 'Cleared network mocks' };
    },
  }),

  defineKeyword({
    name: 'waitForNetworkRequest',
    category: 'verification',
    description: 'Wait for a network response matching urlContains (and optional method/status)',
    argsSchema: z.object({
      urlContains: z.string().min(1),
      method: z.string().min(1).optional(),
      status: z.coerce.number().int().optional(),
      timeoutMs: z.coerce.number().int().positive().optional(),
      saveAs: z.string().min(1).optional(),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      const wantMethod = args.method?.toUpperCase();
      const response = await session.page.waitForResponse(
        (res) => {
          if (!res.url().includes(args.urlContains)) return false;
          if (wantMethod && res.request().method().toUpperCase() !== wantMethod) return false;
          if (args.status !== undefined && res.status() !== args.status) return false;
          return true;
        },
        { timeout: args.timeoutMs ?? ctx.defaultTimeoutMs },
      );

      let bodyText = '';
      try {
        bodyText = await response.text();
      } catch {
        // Response body may be unavailable for redirects or empty responses.
      }
      let parsed: unknown = bodyText;
      try {
        parsed = JSON.parse(bodyText);
      } catch {
        // Keep raw string
      }

      const payload = {
        url: response.url(),
        method: response.request().method(),
        status: response.status(),
        body: parsed,
      };
      if (args.saveAs) {
        ctx.variables[args.saveAs] = payload;
      }
      return {
        status: 'passed',
        message: `Captured ${payload.method} ${payload.url} -> ${payload.status}`,
        data: payload,
      };
    },
  }),

  defineKeyword({
    name: 'getNetworkLog',
    category: 'utility',
    description:
      'Read captured browser HTTP responses during this session and save into a variable',
    argsSchema: z.object({
      urlContains: z.string().optional(),
      saveAs: z.string().min(1).default('networkLog'),
    }),
    execute: async (ctx, args) => {
      const session = getWebSession(ctx);
      const entries = args.urlContains
        ? session.networkLog.filter((e) => e.url.includes(args.urlContains!))
        : [...session.networkLog];
      ctx.variables[args.saveAs] = entries;
      return {
        status: 'passed',
        message: `Saved ${entries.length} network log entry(s) to "${args.saveAs}"`,
        data: { count: entries.length },
      };
    },
  }),
];

import {
  compareCheckpoint,
  defineKeyword,
  isSensitiveKey,
  loadTestData,
  type ExecutionContext,
  type KeywordDefinition,
  type KeywordRegistry,
} from '@skena/core';
import { ApiAuthSchema, ApiRequestSchema, HttpMethodSchema } from '@skena/schema';
import Ajv from 'ajv';
import { z } from 'zod';
import { evaluatePath, executeApiRequest, type ApiResponseData } from './client.js';

export * from './client.js';
export * from './metadata.js';

const LAST_RESPONSE_KEY = 'api:lastResponse';
const ajv = new Ajv({ allErrors: true });

function getLastResponse(ctx: ExecutionContext): ApiResponseData {
  const res = ctx.services.get(LAST_RESPONSE_KEY) as ApiResponseData | undefined;
  if (!res) {
    throw new Error('No API response available. Call "sendRequest" first.');
  }
  return res;
}

export const apiKeywords: Array<KeywordDefinition<unknown>> = [
  defineKeyword({
    name: 'sendRequest',
    category: 'api',
    description: 'Send a REST or SOAP HTTP request from API Requests or inline parameters',
    argsSchema: z.object({
      requestId: z.string().min(1).optional(),
      method: HttpMethodSchema.optional(),
      url: z.string().min(1).optional(),
      protocol: z.enum(['rest', 'soap']).optional(),
      headers: z.record(z.string()).optional(),
      auth: ApiAuthSchema.optional(),
      body: z.string().optional(),
      saveAs: z.string().min(1).optional(),
    }),
    execute: async (ctx, args) => {
      let request;
      if (args.requestId) {
        const stored = ctx.apiRequests.get(args.requestId);
        if (!stored) {
          throw new Error(`API Request "${args.requestId}" not found`);
        }
        request = {
          ...stored,
          method: args.method ?? stored.method,
          url: args.url ?? stored.url,
          headers: { ...stored.headers, ...(args.headers ?? {}) },
          body: args.body ?? stored.body,
        };
      } else if (args.url) {
        request = ApiRequestSchema.parse({
          id: 'inline',
          name: 'Inline Request',
          protocol: args.protocol ?? 'rest',
          method: args.method ?? 'GET',
          url: args.url,
          headers: args.headers ?? {},
          auth: args.auth ?? { type: 'none' },
          body: args.body,
        });
      } else {
        throw new Error('sendRequest requires either "requestId" or "url"');
      }

      const response = await executeApiRequest(request, ctx.variables);
      ctx.services.set(LAST_RESPONSE_KEY, response);
      if (args.saveAs) {
        const savedVal = response.json ?? response.xml ?? response.body;
        ctx.variables[args.saveAs] = savedVal;
        if (isSensitiveKey(args.saveAs) && typeof savedVal === 'string' && savedVal.length >= 3) {
          ctx.secretValues?.add(savedVal);
        }
      }

      return {
        status: 'passed',
        message: `${request.method} ${request.url} -> ${response.status} (${response.durationMs}ms)`,
        data: { status: response.status, durationMs: response.durationMs },
      };
    },
  }),

  defineKeyword({
    name: 'verifyStatusCode',
    category: 'api',
    description: 'Verify the HTTP status code of the last API response',
    argsSchema: z.object({
      expected: z.coerce.number().int(),
    }),
    execute: async (ctx, args) => {
      const res = getLastResponse(ctx);
      if (res.status !== args.expected) {
        return {
          status: 'failed',
          message: `Expected HTTP status ${args.expected}, got ${res.status}`,
        };
      }
      return { status: 'passed', message: `Verified HTTP ${res.status}` };
    },
  }),

  defineKeyword({
    name: 'verifyJsonPath',
    category: 'api',
    description: 'Verify a value at a JSONPath expression in the last JSON response',
    argsSchema: z.object({
      path: z.string().min(1),
      expected: z.unknown(),
    }),
    execute: async (ctx, args) => {
      const res = getLastResponse(ctx);
      if (res.json === undefined) {
        return { status: 'failed', message: 'Last response body is not valid JSON' };
      }
      const actual = evaluatePath(res.json, args.path);
      if (JSON.stringify(actual) !== JSON.stringify(args.expected)) {
        return {
          status: 'failed',
          message: `JSONPath "${args.path}": expected ${JSON.stringify(args.expected)}, got ${JSON.stringify(actual)}`,
        };
      }
      return { status: 'passed', message: `Verified ${args.path}` };
    },
  }),

  defineKeyword({
    name: 'verifySchema',
    category: 'api',
    description: 'Validate the last JSON response against a JSON Schema',
    argsSchema: z.object({
      schema: z.record(z.unknown()),
    }),
    execute: async (ctx, args) => {
      const res = getLastResponse(ctx);
      if (res.json === undefined) {
        return { status: 'failed', message: 'Last response body is not valid JSON' };
      }
      const validate = ajv.compile(args.schema);
      const valid = validate(res.json);
      if (!valid) {
        const msg = (validate.errors ?? [])
          .map((e) => `${e.instancePath || '$'} ${e.message ?? ''}`)
          .join('; ');
        return { status: 'failed', message: `JSON Schema validation failed: ${msg}` };
      }
      return { status: 'passed', message: 'JSON Schema valid' };
    },
  }),

  defineKeyword({
    name: 'verifyXmlPath',
    category: 'api',
    description: 'Verify a value at a path in the last XML/SOAP response',
    argsSchema: z.object({
      path: z.string().min(1),
      expected: z.unknown(),
    }),
    execute: async (ctx, args) => {
      const res = getLastResponse(ctx);
      if (res.xml === undefined) {
        return { status: 'failed', message: 'Last response body is not valid XML' };
      }
      const actual = evaluatePath(res.xml, args.path);
      if (String(actual) !== String(args.expected)) {
        return {
          status: 'failed',
          message: `XML path "${args.path}": expected "${String(args.expected)}", got "${String(actual)}"`,
        };
      }
      return { status: 'passed', message: `Verified XML ${args.path}` };
    },
  }),

  defineKeyword({
    name: 'verifyCheckpoint',
    category: 'verification',
    description: 'Compare actual data with a saved Checkpoint snapshot',
    argsSchema: z.object({
      checkpointId: z.string().min(1),
      source: z.enum(['lastResponse', 'variable', 'dataFile']).default('lastResponse'),
      variableName: z.string().optional(),
      dataFile: z.string().optional(),
    }),
    execute: async (ctx, args) => {
      const cp = ctx.checkpoints.get(args.checkpointId);
      if (!cp) {
        throw new Error(`Checkpoint "${args.checkpointId}" not found`);
      }

      let actual: unknown;
      if (args.source === 'lastResponse') {
        const res = getLastResponse(ctx);
        actual = res.json ?? res.xml ?? res.body;
      } else if (args.source === 'variable') {
        if (!args.variableName) {
          throw new Error('verifyCheckpoint with source="variable" requires "variableName"');
        }
        actual = ctx.variables[args.variableName];
      } else {
        if (!args.dataFile) {
          throw new Error('verifyCheckpoint with source="dataFile" requires "dataFile"');
        }
        actual = await loadTestData(ctx.projectDir, args.dataFile);
      }

      const comparison = compareCheckpoint(cp.expected, actual);
      if (!comparison.matched) {
        return {
          status: 'failed',
          message: `Checkpoint "${cp.name}" mismatch: ${comparison.diffs.join(' | ')}`,
        };
      }
      return { status: 'passed', message: `Checkpoint "${cp.name}" matched` };
    },
  }),

  defineKeyword({
    name: 'extractJsonPath',
    category: 'api',
    description:
      'Extract a value at a JSONPath from the last JSON response and store into a variable',
    argsSchema: z.object({
      path: z.string().min(1),
      saveAs: z.string().min(1),
    }),
    execute: async (ctx, args) => {
      const res = getLastResponse(ctx);
      if (res.json === undefined) {
        return { status: 'failed', message: 'Last response body is not valid JSON' };
      }
      const value = evaluatePath(res.json, args.path);
      if (value === undefined) {
        return {
          status: 'failed',
          message: `JSONPath "${args.path}" returned undefined`,
        };
      }
      ctx.variables[args.saveAs] = value;
      if (isSensitiveKey(args.saveAs) && typeof value === 'string' && value.length >= 3) {
        ctx.secretValues?.add(value);
      }
      return {
        status: 'passed',
        message: `Extracted ${args.path} into "${args.saveAs}"`,
      };
    },
  }),

  defineKeyword({
    name: 'extractHeader',
    category: 'api',
    description: 'Extract an HTTP response header from the last API response into a variable',
    argsSchema: z.object({
      headerName: z.string().min(1),
      saveAs: z.string().min(1),
    }),
    execute: async (ctx, args) => {
      const res = getLastResponse(ctx);
      const target = args.headerName.toLowerCase();
      const entry = Object.entries(res.headers).find(([k]) => k.toLowerCase() === target);
      if (!entry) {
        return {
          status: 'failed',
          message: `Response header "${args.headerName}" not found`,
        };
      }
      ctx.variables[args.saveAs] = entry[1];
      if (isSensitiveKey(args.saveAs) && entry[1].length >= 3) {
        ctx.secretValues?.add(entry[1]);
      }
      return {
        status: 'passed',
        message: `Extracted header "${args.headerName}" into "${args.saveAs}"`,
      };
    },
  }),
];

export function registerApiPlugin(registry: KeywordRegistry): void {
  registry.registerAll(apiKeywords);
}

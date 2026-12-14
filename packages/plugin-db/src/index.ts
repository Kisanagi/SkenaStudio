import { resolve } from 'node:path';
import type { ExecutionContext, KeywordRegistry } from '@skena/core';
import { z } from 'zod';
import { createDbConnection, type DbConnectionAdapter, type DbQueryResult } from './drivers.js';

export * from './drivers.js';
export * from './metadata.js';

const DB_SESSIONS_KEY = 'db:sessions';

interface DbSessionState {
  adapter: DbConnectionAdapter;
  lastResult?: DbQueryResult;
}

function getDbSessions(ctx: ExecutionContext): Map<string, DbSessionState> {
  let map = ctx.services.get(DB_SESSIONS_KEY) as Map<string, DbSessionState> | undefined;
  if (!map) {
    map = new Map();
    ctx.services.set(DB_SESSIONS_KEY, map);
    ctx.cleanupHooks.push(async () => {
      for (const session of map!.values()) {
        await session.adapter.close().catch(() => undefined);
      }
      map!.clear();
    });
  }
  return map;
}

function resolveSafeDbFilePath(projectDir: string, rawPath: string): string {
  const root = resolve(projectDir);
  const full = resolve(root, rawPath);
  if (full !== root && !full.startsWith(`${root}\\`) && !full.startsWith(`${root}/`)) {
    throw new Error(`Database filePath "${rawPath}" escapes project directory`);
  }
  return full;
}

function parseParams(raw: unknown): unknown[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    const parsed = JSON.parse(trimmed) as unknown;
    return Array.isArray(parsed) ? parsed : [parsed];
  }
  return [raw];
}

export function registerDbPlugin(registry: KeywordRegistry): void {
  registry.register({
    name: 'dbConnect',
    category: 'database',
    description: 'Connect to a SQLite, PostgreSQL, MySQL, or SQL Server database',
    argsSchema: z.object({
      engine: z.enum(['sqlite', 'postgres', 'mysql', 'mssql']).default('sqlite'),
      connectionString: z.string().optional(),
      filePath: z.string().optional(),
      host: z.string().optional(),
      port: z.coerce.number().int().positive().optional(),
      user: z.string().optional(),
      password: z.string().optional(),
      database: z.string().optional(),
      alias: z.string().min(1).default('default'),
    }),
    execute: async (ctx, args) => {
      const sessions = getDbSessions(ctx);
      const existing = sessions.get(args.alias);
      if (existing) {
        await existing.adapter.close().catch(() => undefined);
      }

      const resolvedFilePath =
        args.filePath && args.filePath !== ':memory:'
          ? resolveSafeDbFilePath(ctx.projectDir, args.filePath)
          : args.filePath;

      const adapter = await createDbConnection({
        engine: args.engine,
        connectionString: args.connectionString,
        filePath: resolvedFilePath,
        host: args.host,
        port: args.port,
        user: args.user,
        password: args.password,
        database: args.database,
      });

      sessions.set(args.alias, { adapter });
      return { status: 'passed', message: `Connected ${args.engine} (${args.alias})` };
    },
  });

  registry.register({
    name: 'dbQuery',
    category: 'database',
    description: 'Execute a parameterized SQL query and optionally store rows into a variable',
    argsSchema: z.object({
      sql: z.string().min(1),
      params: z.unknown().optional(),
      alias: z.string().min(1).default('default'),
      saveAs: z.string().optional(),
    }),
    execute: async (ctx, args) => {
      const session = getDbSessions(ctx).get(args.alias);
      if (!session) {
        throw new Error(`No active DB connection "${args.alias}". Call "dbConnect" first.`);
      }
      const params = parseParams(args.params);
      const result = await session.adapter.query(args.sql, params);
      session.lastResult = result;
      if (args.saveAs) {
        ctx.variables[args.saveAs] = result.rows;
      }
      return {
        status: 'passed',
        message: `Query returned ${result.rowCount} row(s)`,
        data: result.rows,
      };
    },
  });

  registry.register({
    name: 'dbVerifyRowCount',
    category: 'database',
    description: 'Verify the number of rows returned by the last database query',
    argsSchema: z.object({
      expected: z.coerce.number().int().min(0),
      operator: z.enum(['==', '>', '>=', '<', '<=']).default('=='),
      alias: z.string().min(1).default('default'),
    }),
    execute: async (ctx, args) => {
      const session = getDbSessions(ctx).get(args.alias);
      if (!session?.lastResult) {
        throw new Error(`No query result available for DB "${args.alias}". Call "dbQuery" first.`);
      }
      const actual = session.lastResult.rowCount;
      const ok =
        args.operator === '=='
          ? actual === args.expected
          : args.operator === '>'
            ? actual > args.expected
            : args.operator === '>='
              ? actual >= args.expected
              : args.operator === '<'
                ? actual < args.expected
                : actual <= args.expected;
      if (!ok) {
        return {
          status: 'failed',
          message: `Expected row count ${args.operator} ${args.expected}, got ${actual}`,
        };
      }
      return {
        status: 'passed',
        message: `Row count verified (${actual} ${args.operator} ${args.expected})`,
      };
    },
  });

  registry.register({
    name: 'dbVerifyCellValue',
    category: 'database',
    description: 'Verify a specific cell value (rowIndex + column) from the last database query',
    argsSchema: z.object({
      column: z.string().min(1),
      expected: z.union([z.string(), z.number(), z.boolean()]),
      rowIndex: z.coerce.number().int().min(0).default(0),
      alias: z.string().min(1).default('default'),
    }),
    execute: async (ctx, args) => {
      const session = getDbSessions(ctx).get(args.alias);
      if (!session?.lastResult) {
        throw new Error(`No query result available for DB "${args.alias}". Call "dbQuery" first.`);
      }
      const row = session.lastResult.rows[args.rowIndex];
      if (!row) {
        return {
          status: 'failed',
          message: `Row index ${args.rowIndex} out of bounds (total ${session.lastResult.rows.length})`,
        };
      }
      const actual = row[args.column];
      if (String(actual) !== String(args.expected)) {
        return {
          status: 'failed',
          message: `Expected [${args.rowIndex}].${args.column}="${args.expected}", got "${actual}"`,
        };
      }
      return {
        status: 'passed',
        message: `[${args.rowIndex}].${args.column} == "${args.expected}"`,
      };
    },
  });

  registry.register({
    name: 'dbDisconnect',
    category: 'database',
    description: 'Close an active database connection',
    argsSchema: z.object({
      alias: z.string().min(1).default('default'),
    }),
    execute: async (ctx, args) => {
      const sessions = getDbSessions(ctx);
      const session = sessions.get(args.alias);
      if (session) {
        await session.adapter.close();
        sessions.delete(args.alias);
      }
      return { status: 'passed', message: `Disconnected "${args.alias}"` };
    },
  });
}

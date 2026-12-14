import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs, { type BindParams, type Database as SqlJsDatabase } from 'sql.js';

function locateSqlWasm(file: string): string {
  const localCandidate = join(dirname(fileURLToPath(import.meta.url)), file);
  if (existsSync(localCandidate)) {
    return localCandidate;
  }
  try {
    const req = createRequire(import.meta.url);
    return req.resolve(`sql.js/dist/${file}`);
  } catch {
    return file;
  }
}

export type DbEngine = 'sqlite' | 'postgres' | 'mysql' | 'mssql';

export interface DbConnectConfig {
  engine: DbEngine;
  connectionString?: string;
  filePath?: string;
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
}

export interface DbQueryResult {
  rows: Array<Record<string, unknown>>;
  rowCount: number;
}

export interface DbConnectionAdapter {
  engine: DbEngine;
  query: (sql: string, params: unknown[]) => Promise<DbQueryResult>;
  close: () => Promise<void>;
}

async function createSqliteAdapter(filePath?: string): Promise<DbConnectionAdapter> {
  const SQL = await initSqlJs({ locateFile: locateSqlWasm });
  let db: SqlJsDatabase;
  if (filePath && filePath !== ':memory:' && existsSync(filePath)) {
    const raw = await readFile(filePath);
    db = new SQL.Database(raw);
  } else {
    db = new SQL.Database();
  }

  return {
    engine: 'sqlite',
    query: async (sql, params) => {
      const stmt = db.prepare(sql);
      try {
        if (params.length > 0) {
          stmt.bind(params as BindParams);
        }
        const rows: Array<Record<string, unknown>> = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject() as Record<string, unknown>);
        }
        const modified = db.getRowsModified();
        return { rows, rowCount: rows.length > 0 ? rows.length : modified };
      } finally {
        stmt.free();
      }
    },
    close: async () => {
      if (filePath && filePath !== ':memory:') {
        await mkdir(dirname(filePath), { recursive: true });
        await writeFile(filePath, Buffer.from(db.export()));
      }
      db.close();
    },
  };
}

async function dynamicImportDriver(
  pkgName: string,
  engine: string,
): Promise<Record<string, unknown>> {
  try {
    return (await import(pkgName)) as Record<string, unknown>;
  } catch {
    throw new Error(
      `Driver "${pkgName}" is required for ${engine}. Install it via "pnpm add ${pkgName}".`,
    );
  }
}

async function createPostgresAdapter(cfg: DbConnectConfig): Promise<DbConnectionAdapter> {
  const mod = await dynamicImportDriver('pg', 'PostgreSQL');
  const ClientCtor = (mod.Client ?? (mod.default as { Client?: unknown })?.Client) as new (
    opts: Record<string, unknown>,
  ) => {
    connect: () => Promise<void>;
    query: (
      sql: string,
      params: unknown[],
    ) => Promise<{ rows: Array<Record<string, unknown>>; rowCount: number | null }>;
    end: () => Promise<void>;
  };

  const client = new ClientCtor(
    cfg.connectionString
      ? { connectionString: cfg.connectionString }
      : {
          host: cfg.host ?? '127.0.0.1',
          port: cfg.port ?? 5432,
          user: cfg.user,
          password: cfg.password,
          database: cfg.database,
        },
  );
  await client.connect();
  return {
    engine: 'postgres',
    query: async (sql, params) => {
      const res = await client.query(sql, params);
      return { rows: res.rows ?? [], rowCount: res.rowCount ?? res.rows?.length ?? 0 };
    },
    close: async () => {
      await client.end();
    },
  };
}

async function createMysqlAdapter(cfg: DbConnectConfig): Promise<DbConnectionAdapter> {
  const mod = await dynamicImportDriver('mysql2/promise', 'MySQL');
  const createConnection = (mod.createConnection ??
    (mod.default as { createConnection?: unknown })?.createConnection) as (
    opts: string | Record<string, unknown>,
  ) => Promise<{
    execute: (sql: string, params: unknown[]) => Promise<[unknown, unknown]>;
    end: () => Promise<void>;
  }>;

  const conn = await createConnection(
    cfg.connectionString ?? {
      host: cfg.host ?? '127.0.0.1',
      port: cfg.port ?? 3306,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
    },
  );
  return {
    engine: 'mysql',
    query: async (sql, params) => {
      const [rows] = await conn.execute(sql, params);
      if (Array.isArray(rows)) {
        return { rows: rows as Array<Record<string, unknown>>, rowCount: rows.length };
      }
      const affected = Number((rows as { affectedRows?: number })?.affectedRows ?? 0);
      return { rows: [], rowCount: affected };
    },
    close: async () => {
      await conn.end();
    },
  };
}

async function createMssqlAdapter(cfg: DbConnectConfig): Promise<DbConnectionAdapter> {
  const mod = await dynamicImportDriver('mssql', 'SQL Server');
  const connect = (mod.connect ?? (mod.default as { connect?: unknown })?.connect) as (
    opts: string | Record<string, unknown>,
  ) => Promise<{
    request: () => {
      input: (name: string, val: unknown) => void;
      query: (
        sql: string,
      ) => Promise<{ recordset?: Array<Record<string, unknown>>; rowsAffected?: number[] }>;
    };
    close: () => Promise<void>;
  }>;

  const pool = await connect(
    cfg.connectionString ?? {
      server: cfg.host ?? '127.0.0.1',
      port: cfg.port ?? 1433,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database,
      options: { encrypt: false, trustServerCertificate: true },
    },
  );
  return {
    engine: 'mssql',
    query: async (sql, params) => {
      const req = pool.request();
      params.forEach((p, idx) => req.input(`p${idx + 1}`, p));
      const res = await req.query(sql);
      const rows = res.recordset ?? [];
      return { rows, rowCount: rows.length || res.rowsAffected?.[0] || 0 };
    },
    close: async () => {
      await pool.close();
    },
  };
}

export async function createDbConnection(cfg: DbConnectConfig): Promise<DbConnectionAdapter> {
  switch (cfg.engine) {
    case 'sqlite':
      return createSqliteAdapter(cfg.filePath);
    case 'postgres':
      return createPostgresAdapter(cfg);
    case 'mysql':
      return createMysqlAdapter(cfg);
    case 'mssql':
      return createMssqlAdapter(cfg);
  }
}

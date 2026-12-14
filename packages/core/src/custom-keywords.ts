import { readdir, readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { z } from 'zod';
import type { KeywordRegistry } from './registry.js';
import { importTypeScriptFile } from './ts-loader.js';
import type { ExecutionContext, KeywordDefinition, KeywordResult } from './types.js';

export interface CustomKeywordMeta {
  name: string;
  category: 'custom';
  description: string;
  argNames: string[];
  sourceFile: string;
}

export interface CustomKeywordSpec {
  name: string;
  description?: string;
  argNames?: string[];
  execute: (
    ctx: ExecutionContext,
    args: Record<string, unknown>,
  ) => Promise<KeywordResult | void> | KeywordResult | void;
}

async function collectKeywordFiles(keywordsDir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(keywordsDir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }

  const files: string[] = [];
  for (const entry of entries) {
    const full = join(keywordsDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectKeywordFiles(full)));
    } else if (
      entry.isFile() &&
      (entry.name.endsWith('.ts') || entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) &&
      !entry.name.endsWith('.d.ts') &&
      !entry.name.endsWith('.test.ts')
    ) {
      files.push(full);
    }
  }
  return files.sort();
}

function fileSlug(filePath: string): string {
  return basename(filePath, extname(filePath))
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '');
}

function isCustomKeywordSpec(val: unknown): val is CustomKeywordSpec {
  return (
    val !== null &&
    typeof val === 'object' &&
    typeof (val as CustomKeywordSpec).name === 'string' &&
    (val as CustomKeywordSpec).name.trim().length > 0 &&
    typeof (val as CustomKeywordSpec).execute === 'function'
  );
}

/**
 * Dynamically transpiles and registers all custom keywords in `<projectDir>/Keywords/*.{ts,js,mjs}`.
 * Supports:
 *   1. `export const keywords = [{ name, description, argNames, execute }]`
 *   2. `export default [...]` or `export default { name, execute }`
 *   3. Named exported functions `export async function myAction(ctx, args)` -> `custom.<file>.myAction`
 */
export async function loadCustomKeywords(
  projectDir: string,
  registry: KeywordRegistry,
): Promise<CustomKeywordMeta[]> {
  const keywordsDir = join(projectDir, 'Keywords');
  const files = await collectKeywordFiles(keywordsDir);
  const loaded: CustomKeywordMeta[] = [];

  for (const filePath of files) {
    const mod = await importTypeScriptFile(filePath);
    const slug = fileSlug(filePath) || 'custom';
    const specs: CustomKeywordSpec[] = [];

    if (Array.isArray(mod.keywords)) {
      for (const item of mod.keywords) {
        if (isCustomKeywordSpec(item)) specs.push(item);
      }
    }

    if (Array.isArray(mod.default)) {
      for (const item of mod.default) {
        if (isCustomKeywordSpec(item)) specs.push(item);
      }
    } else if (isCustomKeywordSpec(mod.default)) {
      specs.push(mod.default);
    }

    for (const [exportName, exportVal] of Object.entries(mod)) {
      if (exportName === 'default' || exportName === 'keywords') continue;
      if (typeof exportVal === 'function') {
        specs.push({
          name: `custom.${slug}.${exportName}`,
          description: `Custom keyword ${exportName} from ${basename(filePath)}`,
          argNames: [],
          execute: exportVal as CustomKeywordSpec['execute'],
        });
      }
    }

    for (const spec of specs) {
      const def: KeywordDefinition<Record<string, unknown>> = {
        name: spec.name,
        category: 'custom',
        description: spec.description ?? `Custom keyword from ${basename(filePath)}`,
        argsSchema: z.record(z.unknown()),
        execute: async (ctx, args) => spec.execute(ctx, args),
      };
      registry.register(def);
      loaded.push({
        name: spec.name,
        category: 'custom',
        description: def.description,
        argNames: spec.argNames ?? [],
        sourceFile: `Keywords/${basename(filePath)}`,
      });
    }
  }

  return loaded;
}

/**
 * Static metadata discovery for IDE autocomplete (safe without executing user code).
 */
export async function discoverCustomKeywordMetadata(
  projectDir: string,
): Promise<CustomKeywordMeta[]> {
  const keywordsDir = join(projectDir, 'Keywords');
  const files = await collectKeywordFiles(keywordsDir);
  const results: CustomKeywordMeta[] = [];
  const seen = new Set<string>();

  for (const filePath of files) {
    const content = await readFile(filePath, 'utf-8');
    const rel = `Keywords/${basename(filePath)}`;
    const slug = fileSlug(filePath) || 'custom';

    // Match explicit object specs: { name: 'custom.foo', description: '...', argNames: ['a', 'b'] }
    const objRe =
      /name\s*:\s*['"`]([^'"`]+)['"`][\s\S]{0,400}?(?:description\s*:\s*['"`]([^'"`]*)['"`])?[\s\S]{0,300}?(?:argNames\s*:\s*\[([^\]]*)\])?/g;
    for (const m of content.matchAll(objRe)) {
      const name = m[1]?.trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const description = m[2]?.trim() || `Custom keyword from ${basename(filePath)}`;
      const argNames = m[3]
        ? Array.from(m[3].matchAll(/['"`]([^'"`]+)['"`]/g)).map((a) => a[1]!)
        : [];
      results.push({ name, category: 'custom', description, argNames, sourceFile: rel });
    }

    // Match named exported functions: export [async] function foo(ctx, args)
    const fnRe = /export\s+(?:async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
    for (const m of content.matchAll(fnRe)) {
      const fnName = m[1];
      if (!fnName) continue;
      const fullName = `custom.${slug}.${fnName}`;
      if (seen.has(fullName)) continue;
      seen.add(fullName);
      results.push({
        name: fullName,
        category: 'custom',
        description: `Custom keyword ${fnName} from ${basename(filePath)}`,
        argNames: [],
        sourceFile: rel,
      });
    }
  }

  return results;
}

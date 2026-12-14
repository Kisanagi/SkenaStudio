import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { LogLevel } from './events.js';
import type { TestListener } from './listeners.js';
import type { KeywordRegistry } from './registry.js';
import { importTypeScriptFile } from './ts-loader.js';
import type { KeywordDefinition } from './types.js';

export interface SkenaPlugin {
  id: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  keywords?: Array<KeywordDefinition<unknown>>;
  listeners?: TestListener[];
  register?: (registry: KeywordRegistry) => void | Promise<void>;
}

export interface PluginCatalogItem {
  id: string;
  name: string;
  category: 'official' | 'community';
  description: string;
  keywordsCount: number;
  builtIn: boolean;
}

export const BUILTIN_PLUGIN_CATALOG: PluginCatalogItem[] = [
  {
    id: '@skena/plugin-web',
    name: 'Web Automation (Playwright)',
    category: 'official',
    description:
      'Cross-browser Chromium/Firefox/WebKit actions, Self-Healing, Visual Regression, Network Mocking & HAR',
    keywordsCount: 32,
    builtIn: true,
  },
  {
    id: '@skena/plugin-api',
    name: 'API & Checkpoint Testing',
    category: 'official',
    description:
      'REST/SOAP requests, JSONPath/XML/JSON Schema assertions, API chaining & checkpoints',
    keywordsCount: 8,
    builtIn: true,
  },
  {
    id: '@skena/plugin-db',
    name: 'Database Testing (SQL)',
    category: 'official',
    description:
      'Zero-setup SQLite (WASM) plus PostgreSQL, MySQL, and SQL Server query & assertions',
    keywordsCount: 5,
    builtIn: true,
  },
  {
    id: '@skena/plugin-mobile',
    name: 'Mobile Testing (Android & iOS)',
    category: 'official',
    description:
      'Appium W3C UiAutomator2 (Android) & XCUITest (iOS) gestures, spy & action recorder',
    keywordsCount: 9,
    builtIn: true,
  },
  {
    id: '@skena/plugin-desktop',
    name: 'Cross-OS Desktop Automation',
    category: 'official',
    description:
      'Windows UI Automation sidecar, macOS Accessibility (JXA), and Linux AT-SPI2 bridge',
    keywordsCount: 9,
    builtIn: true,
  },
];

export function defineSkenaPlugin(plugin: SkenaPlugin): SkenaPlugin {
  if (!plugin.id || !plugin.name) {
    throw new Error('defineSkenaPlugin requires non-empty "id" and "name"');
  }
  return plugin;
}

export async function loadProjectPlugins(
  projectDir: string,
  pluginSpecs: readonly string[],
  registry: KeywordRegistry,
  log?: (level: LogLevel, message: string) => void,
): Promise<{ plugins: SkenaPlugin[]; listeners: TestListener[] }> {
  const loadedPlugins: SkenaPlugin[] = [];
  const listeners: TestListener[] = [];

  for (const rawSpec of pluginSpecs) {
    const spec = rawSpec.trim();
    if (!spec) continue;
    // Official built-in plugins are already registered by the runner.
    if (BUILTIN_PLUGIN_CATALOG.some((p) => p.id === spec && p.builtIn)) {
      continue;
    }

    let mod: Record<string, unknown>;
    const root = resolve(projectDir);
    const isLocalPathSpec =
      isAbsolute(spec) ||
      spec.startsWith('.') ||
      spec.endsWith('.ts') ||
      spec.endsWith('.js') ||
      spec.endsWith('.mjs');
    const candidatePath = isAbsolute(spec) ? resolve(spec) : resolve(root, spec);
    if (isLocalPathSpec) {
      if (
        !isAbsolute(spec) &&
        candidatePath !== root &&
        !candidatePath.startsWith(`${root}\\`) &&
        !candidatePath.startsWith(`${root}/`)
      ) {
        throw new Error(`Local plugin path "${spec}" escapes project directory`);
      }
      if (!existsSync(candidatePath)) {
        throw new Error(`Local plugin file not found: ${spec}`);
      }
      if (candidatePath.endsWith('.ts')) {
        mod = await importTypeScriptFile(candidatePath);
      } else {
        mod = (await import(pathToFileURL(candidatePath).href)) as Record<string, unknown>;
      }
    } else if (existsSync(candidatePath)) {
      if (candidatePath.endsWith('.ts')) {
        mod = await importTypeScriptFile(candidatePath);
      } else {
        mod = (await import(pathToFileURL(candidatePath).href)) as Record<string, unknown>;
      }
    } else {
      const req = createRequire(resolve(root, 'package.json'));
      const resolved = req.resolve(spec);
      mod = (await import(pathToFileURL(resolved).href)) as Record<string, unknown>;
    }

    const plugin = (mod.default ?? mod.plugin ?? mod) as SkenaPlugin;
    if (!plugin || typeof plugin !== 'object' || !plugin.name) {
      throw new Error(`Invalid Skena plugin exported by "${spec}"`);
    }

    if (plugin.keywords?.length) {
      registry.registerAll(plugin.keywords);
    }
    if (plugin.register) {
      await plugin.register(registry);
    }
    if (plugin.listeners?.length) {
      listeners.push(...plugin.listeners);
    }

    loadedPlugins.push(plugin);
    log?.('info', `Loaded plugin "${plugin.name}" (${plugin.version ?? '0.0.0'}) from ${spec}`);
  }

  return { plugins: loadedPlugins, listeners };
}

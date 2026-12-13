import type { ExecutionContext, KeywordDefinition, KeywordResult } from './types.js';

export function defineKeyword<TArgs>(
  definition: KeywordDefinition<TArgs>,
): KeywordDefinition<unknown> {
  return definition as KeywordDefinition<unknown>;
}

export class KeywordRegistry {
  private readonly keywords = new Map<string, KeywordDefinition<unknown>>();

  register<TArgs>(definition: KeywordDefinition<TArgs>): void {
    if (this.keywords.has(definition.name)) {
      throw new Error(`Keyword "${definition.name}" is already registered`);
    }
    this.keywords.set(definition.name, definition as KeywordDefinition<unknown>);
  }

  registerAll(definitions: Array<KeywordDefinition<unknown>>): void {
    for (const def of definitions) {
      this.register(def);
    }
  }

  has(name: string): boolean {
    return this.keywords.has(name);
  }

  get(name: string): KeywordDefinition<unknown> | undefined {
    return this.keywords.get(name);
  }

  list(): Array<KeywordDefinition<unknown>> {
    return Array.from(this.keywords.values());
  }

  async execute(
    name: string,
    ctx: ExecutionContext,
    rawArgs: Record<string, unknown>,
  ): Promise<KeywordResult> {
    const def = this.keywords.get(name);
    if (!def) {
      throw new Error(`Unknown keyword: "${name}"`);
    }

    const parsed = def.argsSchema.safeParse(rawArgs);
    if (!parsed.success) {
      throw new Error(`Invalid arguments for keyword "${name}": ${parsed.error.message}`);
    }

    const result = await def.execute(ctx, parsed.data);
    if (!result) {
      return { status: 'passed' };
    }
    return result;
  }
}

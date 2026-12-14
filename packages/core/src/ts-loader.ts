import { readFile } from 'node:fs/promises';
import { transform } from 'sucrase';

export function transpileTypeScriptToJs(source: string, filePath?: string): string {
  const result = transform(source, {
    transforms: ['typescript'],
    filePath,
    disableESTransforms: true,
  });
  return result.code;
}

export async function importTypeScriptSource(
  source: string,
  filePath?: string,
): Promise<Record<string, unknown>> {
  const js = transpileTypeScriptToJs(source, filePath);
  const encoded = Buffer.from(js, 'utf-8').toString('base64');
  return (await import(`data:text/javascript;base64,${encoded}`)) as Record<string, unknown>;
}

export async function importTypeScriptFile(filePath: string): Promise<Record<string, unknown>> {
  const source = await readFile(filePath, 'utf-8');
  return importTypeScriptSource(source, filePath);
}

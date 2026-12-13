import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { generateTestCaseWithLlm, listOllamaModels } from './ai-service.js';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/api/tags') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          models: [{ name: 'qwen2.5-coder:7b' }, { name: 'llama3.2:3b' }],
        }),
      );
      return;
    }

    if (req.url === '/v1/chat/completions') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  '```json\n{"id":"tc-ai-login","name":"AI Login","steps":[{"id":"step-1","keyword":"openBrowser","args":{"url":"https://example.com"}}]}\n```',
              },
            },
          ],
        }),
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Bind failed');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

describe('@skena/app AI service', () => {
  it('lists installed local Ollama models via /api/tags', async () => {
    const models = await listOllamaModels(`${baseUrl}/v1`);
    expect(models).toEqual(['qwen2.5-coder:7b', 'llama3.2:3b']);
  });

  it('generates and Zod-validates a TestCase from an Ollama-compatible endpoint', async () => {
    const tc = await generateTestCaseWithLlm({
      config: {
        provider: 'ollama',
        baseUrl: `${baseUrl}/v1`,
        model: 'qwen2.5-coder:7b',
      },
      prompt: 'Buka example.com',
      caseName: 'AI Login',
      keywords: [
        { name: 'openBrowser', category: 'navigation', description: 'Open URL', argNames: ['url'] },
      ],
      objectIds: [],
    });

    expect(tc.id).toBe('tc-ai-login');
    expect(tc.steps).toHaveLength(1);
    expect(tc.steps[0]?.keyword).toBe('openBrowser');
  });

  it('rejects cloud provider calls when API key is missing', async () => {
    await expect(
      generateTestCaseWithLlm({
        config: { provider: 'openai', baseUrl: `${baseUrl}/v1`, model: 'gpt-4o-mini' },
        prompt: 'Login',
        caseName: 'Login',
        keywords: [],
        objectIds: [],
      }),
    ).rejects.toThrow(/API Key/i);
  });
});

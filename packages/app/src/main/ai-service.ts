import { TestCaseSchema, type TestCase } from '@skena/schema';
import type { AiProvider, KeywordMeta } from '../shared/ipc.js';
import {
  AI_DEFAULT_MAX_TOKENS,
  AI_DEFAULT_TEMPERATURE,
  buildTestCaseSystemPrompt,
  buildTestCaseUserPrompt,
} from './ai-prompts.js';

export interface LlmConfig {
  provider: AiProvider;
  baseUrl: string;
  model: string;
  apiKey?: string | null;
}

export function getDefaultBaseUrl(provider: AiProvider): string {
  switch (provider) {
    case 'ollama':
      return 'http://127.0.0.1:11434/v1';
    case 'openai':
      return 'https://api.openai.com/v1';
    case 'gemini':
      return 'https://generativelanguage.googleapis.com/v1beta/openai';
    case 'anthropic':
      return 'https://api.anthropic.com/v1';
    case 'custom':
      return 'http://127.0.0.1:11434/v1';
  }
}

const OLLAMA_TAGS_TIMEOUT_MS = 10000;
const LLM_REQUEST_TIMEOUT_MS = 120000;

export async function listOllamaModels(rawBaseUrl: string): Promise<string[]> {
  const origin = rawBaseUrl.replace(/\/v1\/?$/, '').replace(/\/+$/, '');
  const res = await fetch(`${origin}/api/tags`, {
    signal: AbortSignal.timeout(OLLAMA_TAGS_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(
      `Ollama tidak merespons (HTTP ${res.status}). Pastikan Ollama sedang berjalan.`,
    );
  }
  const data = (await res.json()) as { models?: Array<{ name?: string }> };
  return (data.models ?? []).map((m) => m.name).filter((n): n is string => Boolean(n));
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced?.[1] ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(candidate);
}

export async function generateTestCaseWithLlm(params: {
  config: LlmConfig;
  prompt: string;
  caseName: string;
  keywords: KeywordMeta[];
  objectIds: string[];
}): Promise<TestCase> {
  const { config, prompt, caseName, keywords, objectIds } = params;
  const baseUrl = (config.baseUrl.trim() || getDefaultBaseUrl(config.provider)).replace(/\/+$/, '');

  if (config.provider !== 'ollama' && config.provider !== 'custom' && !config.apiKey) {
    throw new Error(
      `API Key untuk provider "${config.provider}" belum diatur. Silakan isi di Settings → AI, atau pilih Ollama (Lokal).`,
    );
  }

  const systemPrompt = buildTestCaseSystemPrompt(keywords, objectIds);
  const userPrompt = buildTestCaseUserPrompt(caseName, prompt);

  let content = '';
  if (config.provider === 'anthropic') {
    const res = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey ?? '',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: AI_DEFAULT_MAX_TOKENS,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
      signal: AbortSignal.timeout(LLM_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Anthropic API error HTTP ${res.status}: ${await res.text()}`);
    }
    const json = (await res.json()) as { content?: Array<{ text?: string }> };
    content = json.content?.[0]?.text ?? '';
  } else {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.apiKey) {
      headers['Authorization'] = `Bearer ${config.apiKey}`;
    }
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.model,
        temperature: AI_DEFAULT_TEMPERATURE,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(LLM_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`LLM API error HTTP ${res.status}: ${await res.text()}`);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    content = json.choices?.[0]?.message?.content ?? '';
  }

  if (!content.trim()) {
    throw new Error('LLM returned an empty response.');
  }

  const rawJson = extractJsonObject(content);
  return TestCaseSchema.parse(rawJson);
}

import { safeJsonParse } from '../shared/index.js';
import type { ProjectType } from '../shared/index.js';
import { SYSTEM_PROMPT, buildDelimitedUserPrompt } from './prompt.js';

export interface AnalysisProvider {
  analyze(text: string, projectType?: string): Promise<unknown>;
}

export type ProviderFailureKind = 'TIMEOUT' | 'PROVIDER_ERROR' | 'INVALID_OUTPUT';

export class ProviderError extends Error {
  public readonly kind: ProviderFailureKind;
  public readonly retryable: boolean;
  public readonly upstreamStatus?: number;

  public constructor(
    kind: ProviderFailureKind,
    message: string,
    retryable: boolean,
    upstreamStatus?: number
  ) {
    super(message);
    this.name = 'ProviderError';
    this.kind = kind;
    this.retryable = retryable;
    if (upstreamStatus !== undefined) {
      this.upstreamStatus = upstreamStatus;
    }
  }
}

export interface AdapterOptions {
  apiKey: string;
  modelName: string;
  timeoutMs?: number;
  maxOutputTokens?: number;
  fetchImpl?: typeof fetch;
}

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['projectType', 'items', 'missingFields'],
  properties: {
    projectType: {
      type: 'STRING',
      enum: ['website', 'app', 'design', 'content', 'other']
    },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['id', 'category', 'label', 'status', 'evidence', 'reason'],
        properties: {
          id: { type: 'STRING' },
          category: {
            type: 'STRING',
            enum: [
              'deliverable',
              'feature',
              'constraint',
              'date',
              'responsibility',
              'quality',
              'other'
            ]
          },
          label: { type: 'STRING' },
          status: { type: 'STRING', enum: ['confirmed', 'unclear'] },
          conflict: { type: 'BOOLEAN' },
          reason: { type: 'STRING' },
          evidence: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              required: ['quote', 'start', 'end'],
              properties: {
                quote: { type: 'STRING' },
                start: { type: 'INTEGER' },
                end: { type: 'INTEGER' }
              }
            }
          }
        }
      }
    },
    missingFields: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['id', 'field', 'question', 'priority', 'why'],
        properties: {
          id: { type: 'STRING' },
          field: { type: 'STRING' },
          question: { type: 'STRING' },
          priority: { type: 'INTEGER' },
          why: { type: 'STRING' }
        }
      }
    },
    questions: {
      type: 'ARRAY',
      items: { type: 'STRING' }
    }
  }
} as const;

interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

interface OpenAICompatibleResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

function normalizeProjectTypeHint(projectType?: string): ProjectType | undefined {
  if (
    projectType === 'website' ||
    projectType === 'app' ||
    projectType === 'design' ||
    projectType === 'content' ||
    projectType === 'other'
  ) {
    return projectType;
  }
  return undefined;
}

function stripOptionalMarkdownJsonFence(raw: string): string {
  let trimmed = raw.trim();
  const thinkEnd = trimmed.lastIndexOf('</think>');
  if (trimmed.startsWith('<think>') && thinkEnd !== -1) {
    trimmed = trimmed.slice(thinkEnd + '</think>'.length).trim();
  }
  if (trimmed.startsWith('```')) {
    const firstNewline = trimmed.indexOf('\n');
    const lastFence = trimmed.lastIndexOf('```');
    if (firstNewline !== -1 && lastFence > firstNewline) {
      trimmed = trimmed.slice(firstNewline + 1, lastFence).trim();
    }
  }
  if (!trimmed.startsWith('{')) {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return trimmed.slice(firstBrace, lastBrace + 1).trim();
    }
  }
  return trimmed;
}

export class GeminiAnalysisProvider implements AnalysisProvider {
  private readonly apiKey: string;
  private readonly modelName: string;
  private readonly timeoutMs: number;
  private readonly maxOutputTokens: number;
  private readonly fetchImpl: typeof fetch;

  public constructor(options: AdapterOptions) {
    this.apiKey = options.apiKey;
    this.modelName = options.modelName;
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.maxOutputTokens = options.maxOutputTokens ?? 2048;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  public async analyze(text: string, projectType?: string): Promise<unknown> {
    const { userPrompt } = buildDelimitedUserPrompt(text, normalizeProjectTypeHint(projectType));
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.modelName
    )}:generateContent`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }]
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }]
            }
          ],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: this.maxOutputTokens,
            responseMimeType: 'application/json',
            responseSchema: GEMINI_RESPONSE_SCHEMA
          }
        })
      });

      if (response.status >= 500) {
        throw new ProviderError(
          'PROVIDER_ERROR',
          'Upstream provider 5xx response.',
          true,
          response.status
        );
      }
      if (!response.ok) {
        throw new ProviderError(
          'PROVIDER_ERROR',
          'Upstream provider rejected request.',
          false,
          response.status
        );
      }

      const rawWrapper = await response.text();
      let parsedWrapper: GeminiApiResponse;
      try {
        parsedWrapper = safeJsonParse(rawWrapper) as GeminiApiResponse;
      } catch {
        throw new ProviderError('INVALID_OUTPUT', 'Malformed JSON envelope from provider.', false);
      }

      const candidateText = parsedWrapper.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof candidateText !== 'string' || candidateText.trim().length === 0) {
        throw new ProviderError('INVALID_OUTPUT', 'Empty candidate output from provider.', false);
      }

      try {
        return safeJsonParse(candidateText);
      } catch {
        throw new ProviderError('INVALID_OUTPUT', 'Malformed JSON proposal from provider.', false);
      }
    } catch (err) {
      if (err instanceof ProviderError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ProviderError('TIMEOUT', 'Provider call timed out.', false);
      }
      throw new ProviderError('PROVIDER_ERROR', 'Network failure calling provider.', true);
    } finally {
      clearTimeout(timer);
    }
  }
}

export class NvidiaAnalysisProvider implements AnalysisProvider {
  private readonly apiKey: string;
  private readonly modelName: string;
  private readonly timeoutMs: number;
  private readonly maxOutputTokens: number;
  private readonly fetchImpl: typeof fetch;

  public constructor(options: AdapterOptions) {
    this.apiKey = options.apiKey;
    this.modelName = options.modelName;
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.maxOutputTokens = options.maxOutputTokens ?? 2048;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  public async analyze(text: string, projectType?: string): Promise<unknown> {
    const { userPrompt } = buildDelimitedUserPrompt(text, normalizeProjectTypeHint(projectType));
    const endpoint = 'https://integrate.api.nvidia.com/v1/chat/completions';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    const isNemotron = this.modelName.toLowerCase().includes('nemotron');

    try {
      const response = await this.fetchImpl(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: this.modelName,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt }
          ],
          temperature: 0,
          max_tokens: this.maxOutputTokens,
          stream: false,
          ...(isNemotron ? { chat_template_kwargs: { enable_thinking: false } } : {})
        })
      });

      if (response.status >= 500) {
        throw new ProviderError(
          'PROVIDER_ERROR',
          'Upstream provider 5xx response.',
          true,
          response.status
        );
      }
      if (!response.ok) {
        throw new ProviderError(
          'PROVIDER_ERROR',
          'Upstream provider rejected request.',
          false,
          response.status
        );
      }

      const rawWrapper = await response.text();
      let parsedWrapper: OpenAICompatibleResponse;
      try {
        parsedWrapper = safeJsonParse(rawWrapper) as OpenAICompatibleResponse;
      } catch {
        throw new ProviderError('INVALID_OUTPUT', 'Malformed JSON envelope from provider.', false);
      }

      const contentText = parsedWrapper.choices?.[0]?.message?.content;
      if (typeof contentText !== 'string' || contentText.trim().length === 0) {
        throw new ProviderError('INVALID_OUTPUT', 'Empty choice output from provider.', false);
      }

      try {
        return safeJsonParse(stripOptionalMarkdownJsonFence(contentText));
      } catch {
        throw new ProviderError('INVALID_OUTPUT', 'Malformed JSON proposal from provider.', false);
      }
    } catch (err) {
      if (err instanceof ProviderError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ProviderError('TIMEOUT', 'Provider call timed out.', false);
      }
      throw new ProviderError('PROVIDER_ERROR', 'Network failure calling provider.', true);
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createProviderFromEnv(fetchImpl?: typeof fetch): AnalysisProvider | null {
  const modelName = process.env.MODEL_NAME?.trim();
  if (!modelName) {
    return null;
  }

  const preferred = process.env.AI_PROVIDER?.trim().toLowerCase();
  const nvidiaKey = process.env.NVIDIA_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (preferred === 'gemini') {
    return geminiKey
      ? new GeminiAnalysisProvider({
          apiKey: geminiKey,
          modelName,
          timeoutMs: 20_000,
          maxOutputTokens: 2048,
          ...(fetchImpl ? { fetchImpl } : {})
        })
      : null;
  }

  if (preferred === 'nvidia' || nvidiaKey) {
    return nvidiaKey
      ? new NvidiaAnalysisProvider({
          apiKey: nvidiaKey,
          modelName,
          timeoutMs: 20_000,
          maxOutputTokens: 2048,
          ...(fetchImpl ? { fetchImpl } : {})
        })
      : null;
  }

  if (geminiKey) {
    return new GeminiAnalysisProvider({
      apiKey: geminiKey,
      modelName,
      timeoutMs: 20_000,
      maxOutputTokens: 2048,
      ...(fetchImpl ? { fetchImpl } : {})
    });
  }

  return null;
}

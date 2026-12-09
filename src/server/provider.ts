import { safeJsonParse } from '../shared/index';
import type { ProjectType } from '../shared/index';
import { SYSTEM_PROMPT, buildDelimitedUserPrompt } from './prompt';

export interface AnalysisProvider {
  analyze(text: string, projectType?: string): Promise<unknown>;
}

export type ProviderFailureKind = 'TIMEOUT' | 'PROVIDER_ERROR' | 'INVALID_OUTPUT';

export class ProviderError extends Error {
  public readonly kind: ProviderFailureKind;
  public readonly retryable: boolean;

  public constructor(kind: ProviderFailureKind, message: string, retryable: boolean) {
    super(message);
    this.name = 'ProviderError';
    this.kind = kind;
    this.retryable = retryable;
  }
}

export interface GeminiAdapterOptions {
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

export class GeminiAnalysisProvider implements AnalysisProvider {
  private readonly apiKey: string;
  private readonly modelName: string;
  private readonly timeoutMs: number;
  private readonly maxOutputTokens: number;
  private readonly fetchImpl: typeof fetch;

  public constructor(options: GeminiAdapterOptions) {
    this.apiKey = options.apiKey;
    this.modelName = options.modelName;
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.maxOutputTokens = options.maxOutputTokens ?? 2048;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  public async analyze(text: string, projectType?: string): Promise<unknown> {
    const hint =
      projectType === 'website' ||
      projectType === 'app' ||
      projectType === 'design' ||
      projectType === 'content' ||
      projectType === 'other'
        ? (projectType as ProjectType)
        : undefined;

    const { userPrompt } = buildDelimitedUserPrompt(text, hint);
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
        throw new ProviderError('PROVIDER_ERROR', 'Upstream provider 5xx response.', true);
      }
      if (!response.ok) {
        throw new ProviderError('PROVIDER_ERROR', 'Upstream provider rejected request.', false);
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

export function createGeminiProviderFromEnv(
  fetchImpl?: typeof fetch
): GeminiAnalysisProvider | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const modelName = process.env.MODEL_NAME?.trim();
  if (!apiKey || !modelName) {
    return null;
  }
  return new GeminiAnalysisProvider({
    apiKey,
    modelName,
    timeoutMs: 20_000,
    maxOutputTokens: 2048,
    ...(fetchImpl ? { fetchImpl } : {})
  });
}

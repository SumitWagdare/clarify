import { z } from 'zod';

export const MAX_REQUEST_LENGTH = 4000;
export const MIN_REQUEST_LENGTH = 1;
export const MAX_QUESTIONS = 8;
export const MAX_QUESTION_LENGTH = 160;
export const TBC_VALUE = 'To be confirmed';

export const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively inspects a parsed JSON value and throws if any own property name
 * matches prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
 */
export function assertNoDangerousKeys(value: unknown, depth = 0): void {
  if (depth > 32 || value === null || typeof value !== 'object') {
    return;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      assertNoDangerousKeys(entry, depth + 1);
    }
    return;
  }

  for (const key of Object.getOwnPropertyNames(value)) {
    if (DANGEROUS_KEYS.has(key)) {
      throw new Error(`Disallowed JSON key: ${key}`);
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor && 'value' in descriptor) {
      assertNoDangerousKeys(descriptor.value, depth + 1);
    }
  }
}

/**
 * Parses raw JSON inside try/catch and rejects prototype-pollution keys
 * before passing the result to a strict Zod schema.
 */
export function safeJsonParse(rawText: string): unknown {
  const parsed: unknown = JSON.parse(rawText);
  assertNoDangerousKeys(parsed);
  return parsed;
}

export const ProjectTypeSchema = z.enum([
  'website',
  'app',
  'design',
  'content',
  'other'
]);

export const ItemCategorySchema = z.enum([
  'deliverable',
  'feature',
  'constraint',
  'date',
  'responsibility',
  'quality',
  'other'
]);

export const ItemStatusSchema = z.enum(['confirmed', 'unclear']);

export const EvidenceSchema = z
  .object({
    quote: z.string().min(2).max(200),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive()
  })
  .strict()
  .refine((ev) => ev.end > ev.start, {
    message: 'Evidence end offset must exceed start offset'
  });

export const ItemSchema = z
  .object({
    id: z.string().min(1).max(64),
    category: ItemCategorySchema,
    label: z.string().min(1).max(80),
    status: ItemStatusSchema,
    evidence: z.array(EvidenceSchema).min(1).max(3),
    conflict: z.boolean().optional(),
    reason: z.string().min(1).max(200)
  })
  .strict();

export const MissingFieldSchema = z
  .object({
    id: z.string().min(1).max(64),
    field: z.string().min(1).max(80),
    question: z.string().min(1).max(MAX_QUESTION_LENGTH),
    priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    why: z.string().min(1).max(160)
  })
  .strict();

export const BriefFieldStatusSchema = z.enum(['confirmed', 'tbc']);

export const BriefFieldSchema = z
  .object({
    key: z.string().min(1).max(80),
    value: z.string().min(1).max(500),
    status: BriefFieldStatusSchema,
    sourceItemIds: z.array(z.string().min(1).max(64)),
    editedByUser: z.boolean()
  })
  .strict();

export const AnalysisResultSchema = z
  .object({
    analysisId: z.string().min(1).max(64),
    originalRequest: z.string().min(MIN_REQUEST_LENGTH).max(MAX_REQUEST_LENGTH),
    normalizedNotice: z.string().min(1).max(240).optional(),
    projectType: ProjectTypeSchema,
    items: z.array(ItemSchema),
    missingFields: z.array(MissingFieldSchema),
    brief: z.array(BriefFieldSchema),
    questions: z.array(z.string().min(1).max(MAX_QUESTION_LENGTH)).max(MAX_QUESTIONS),
    removedCount: z.number().int().nonnegative()
  })
  .strict();

/**
 * Strict schema for unvalidated model proposals prior to deterministic
 * quote verification, semantic guards, and brief construction.
 */
export const ModelProposalSchema = z
  .object({
    projectType: ProjectTypeSchema,
    items: z.array(ItemSchema).max(40),
    missingFields: z.array(MissingFieldSchema).max(20),
    questions: z.array(z.string().min(1).max(MAX_QUESTION_LENGTH)).max(MAX_QUESTIONS).optional()
  })
  .strict();

export const AnalyzeRequestBodySchema = z
  .object({
    request_text: z.string(),
    project_type: ProjectTypeSchema.optional()
  })
  .strict();

export const ApiErrorCodeSchema = z.enum([
  'INPUT_INVALID',
  'RATE_LIMITED',
  'TIMEOUT',
  'PROVIDER_ERROR',
  'INVALID_OUTPUT'
]);

export const ApiErrorResponseSchema = z
  .object({
    error: ApiErrorCodeSchema
  })
  .strict();

import type { z } from 'zod';
import type {
  AnalysisResultSchema,
  AnalyzeRequestBodySchema,
  ApiErrorCodeSchema,
  ApiErrorResponseSchema,
  BriefFieldSchema,
  BriefFieldStatusSchema,
  EvidenceSchema,
  ItemCategorySchema,
  ItemSchema,
  ItemStatusSchema,
  MissingFieldSchema,
  ModelProposalSchema,
  ProjectTypeSchema
} from './schemas.js';

export type ProjectType = z.infer<typeof ProjectTypeSchema>;
export type ItemCategory = z.infer<typeof ItemCategorySchema>;
export type ItemStatus = z.infer<typeof ItemStatusSchema>;
export type Evidence = z.infer<typeof EvidenceSchema>;
export type Item = z.infer<typeof ItemSchema>;
export type MissingField = z.infer<typeof MissingFieldSchema>;
export type BriefFieldStatus = z.infer<typeof BriefFieldStatusSchema>;
export type BriefField = z.infer<typeof BriefFieldSchema>;
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;
export type ModelProposal = z.infer<typeof ModelProposalSchema>;
export type AnalyzeRequestBody = z.infer<typeof AnalyzeRequestBodySchema>;
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

export interface SanitisedInput {
  analysedText: string;
  wasNormalized: boolean;
  normalizedNotice?: string;
}

export interface SampleRequest {
  id: 'vague' | 'partial' | 'conflicting';
  title: string;
  description: string;
  projectTypeHint?: ProjectType;
  text: string;
}

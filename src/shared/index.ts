export const APP_NAME = 'Clarify';

export { analyzeLocal } from './analyzeLocal';
export { buildBrief } from './briefBuilder';
export {
  detectProjectType,
  getFieldLabel,
  getRegistryFields,
  PROJECT_TYPE_REGISTRY
} from './registry';
export { computeMissingFields, isFieldSatisfied, runRulesEngine, splitSentences } from './rulesEngine';
export { SYNTHETIC_SAMPLES } from './samples';
export { InputValidationError, sanitiseRequestText } from './sanitiser';
export type { SanitiseErrorCode } from './sanitiser';
export {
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
  MAX_QUESTIONS,
  MAX_QUESTION_LENGTH,
  MAX_REQUEST_LENGTH,
  MIN_REQUEST_LENGTH,
  MissingFieldSchema,
  ModelProposalSchema,
  ProjectTypeSchema,
  TBC_VALUE,
  assertNoDangerousKeys,
  safeJsonParse
} from './schemas';
export type * from './types';
export {
  ValidatorRejectionError,
  containsConditional,
  containsHedge,
  containsNegation,
  containsRelativeDate,
  hasExplicitCalendarDate,
  isValidQuestion,
  validateAnalysisProposal
} from './validator';

export const APP_NAME = 'Clarify';

export { analyzeLocal } from './analyzeLocal.js';
export { buildBrief } from './briefBuilder.js';
export {
  detectProjectType,
  getFieldLabel,
  getRegistryFields,
  PROJECT_TYPE_REGISTRY
} from './registry.js';
export { computeMissingFields, isFieldSatisfied, runRulesEngine, splitSentences } from './rulesEngine.js';
export { SYNTHETIC_SAMPLES } from './samples.js';
export { InputValidationError, sanitiseRequestText } from './sanitiser.js';
export type { SanitiseErrorCode } from './sanitiser.js';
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
} from './schemas.js';
export type * from './types.js';
export {
  ValidatorRejectionError,
  containsConditional,
  containsHedge,
  containsNegation,
  containsRelativeDate,
  hasExplicitCalendarDate,
  isValidQuestion,
  validateAnalysisProposal
} from './validator.js';

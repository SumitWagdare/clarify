import { runRulesEngine } from './rulesEngine.js';
import { sanitiseRequestText } from './sanitiser.js';
import type { AnalysisResult, ProjectType } from './types.js';
import { validateAnalysisProposal } from './validator.js';

/**
 * End-to-end deterministic local analysis pipeline (Rules-only mode).
 * Performs zero network calls.
 */
export function analyzeLocal(
  rawRequestText: string,
  projectTypeHint?: ProjectType
): AnalysisResult {
  const sanitised = sanitiseRequestText(rawRequestText);
  const rules = runRulesEngine(sanitised.analysedText, projectTypeHint);

  return validateAnalysisProposal(
    sanitised.analysedText,
    {
      projectType: rules.projectType,
      items: rules.items,
      missingFields: rules.missingFields
    },
    {
      ...(sanitised.normalizedNotice ? { normalizedNotice: sanitised.normalizedNotice } : {})
    }
  );
}

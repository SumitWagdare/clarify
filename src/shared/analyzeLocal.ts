import { runRulesEngine } from './rulesEngine';
import { sanitiseRequestText } from './sanitiser';
import type { AnalysisResult, ProjectType } from './types';
import { validateAnalysisProposal } from './validator';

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

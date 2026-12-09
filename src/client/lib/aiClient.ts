import {
  AnalysisResultSchema,
  ApiErrorResponseSchema,
  ValidatorRejectionError,
  safeJsonParse,
  sanitiseRequestText,
  validateAnalysisProposal
} from '../../shared/index';
import type { AnalysisResult, ProjectType } from '../../shared/index';

/**
 * Calls POST /api/analyze (only after explicit user consent) and re-runs
 * deterministic client-side schema and validator checks on the response.
 */
export async function analyzeWithServer(
  rawRequestText: string,
  projectTypeHint?: ProjectType
): Promise<AnalysisResult> {
  const sanitised = sanitiseRequestText(rawRequestText);

  let response: Response;
  try {
    response = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        request_text: rawRequestText,
        ...(projectTypeHint ? { project_type: projectTypeHint } : {})
      })
    });
  } catch {
    throw new Error('PROVIDER_ERROR');
  }

  const rawBody = await response.text();
  let parsedJson: unknown;
  try {
    parsedJson = safeJsonParse(rawBody);
  } catch {
    throw new Error(response.ok ? 'INVALID_OUTPUT' : 'PROVIDER_ERROR');
  }

  if (!response.ok) {
    const errParsed = ApiErrorResponseSchema.safeParse(parsedJson);
    if (errParsed.success) {
      throw new Error(errParsed.data.error);
    }
    throw new Error('PROVIDER_ERROR');
  }

  const schemaParsed = AnalysisResultSchema.safeParse(parsedJson);
  if (!schemaParsed.success) {
    throw new ValidatorRejectionError('Server response failed strict AnalysisResult schema.');
  }

  const serverResult = schemaParsed.data;
  const revalidated = validateAnalysisProposal(
    sanitised.analysedText,
    {
      projectType: serverResult.projectType,
      items: serverResult.items,
      missingFields: serverResult.missingFields,
      questions: serverResult.questions
    },
    {
      analysisId: serverResult.analysisId,
      ...(serverResult.normalizedNotice
        ? { normalizedNotice: serverResult.normalizedNotice }
        : sanitised.normalizedNotice
          ? { normalizedNotice: sanitised.normalizedNotice }
          : {})
    }
  );

  return {
    ...revalidated,
    removedCount: serverResult.removedCount + revalidated.removedCount
  };
}

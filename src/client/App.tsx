import { useMemo, useState } from 'react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import {
  APP_NAME,
  InputValidationError,
  ValidatorRejectionError,
  analyzeLocal,
  buildBrief,
  computeMissingFields,
  getFieldLabel,
  isValidQuestion,
  sanitiseRequestText
} from '../shared/index';
import type {
  AnalysisResult,
  ApiErrorCode,
  BriefField,
  Item,
  MissingField,
  ProjectType,
  SampleRequest
} from '../shared/index';
import { BriefPanel } from './components/BriefPanel';
import { FindingsPanel } from './components/FindingsPanel';
import { HighlightedText } from './components/HighlightedText';
import { InputPanel } from './components/InputPanel';
import type { AnalysisMode } from './components/InputPanel';
import { QuestionsPanel } from './components/QuestionsPanel';
import { analyzeWithServer } from './lib/aiClient';
import { copyPlainText } from './lib/clipboard';

export interface ErrorBannerState {
  code: ApiErrorCode | 'INPUT_BLANK' | 'INPUT_OVER_LIMIT' | 'INPUT_NOT_STRING' | 'CONSENT_REQUIRED';
  message: string;
  canRetry: boolean;
  canFallbackToRules: boolean;
}

export interface AnalyzeApiCaller {
  (requestText: string, projectTypeHint?: ProjectType): Promise<AnalysisResult>;
}

export interface AppProps {
  analyzeRemote?: AnalyzeApiCaller;
}

function mergeBriefWithUserEdits(
  freshBrief: readonly BriefField[],
  existingBrief: readonly BriefField[]
): BriefField[] {
  const editedByKey = new Map(
    existingBrief.filter((f) => f.editedByUser).map((f) => [f.key, f] as const)
  );
  return freshBrief.map((field) => {
    const edited = editedByKey.get(field.key);
    return edited ? edited : field;
  });
}

function deriveQuestions(
  missingFields: readonly MissingField[],
  baseQuestions: readonly string[],
  notApplicableFields: ReadonlySet<string>,
  analysedText: string
): string[] {
  const suppressedQuestions = new Set(
    missingFields
      .filter((mf) => notApplicableFields.has(mf.field))
      .map((mf) => mf.question.trim().toLowerCase())
  );

  const candidates: Array<{ question: string; priority: 1 | 2 | 3; order: number }> = [];
  let order = 0;

  for (const mf of missingFields) {
    if (!notApplicableFields.has(mf.field)) {
      candidates.push({ question: mf.question.trim(), priority: mf.priority, order: order++ });
    }
  }

  for (const q of baseQuestions) {
    if (!suppressedQuestions.has(q.trim().toLowerCase())) {
      candidates.push({ question: q.trim(), priority: 3, order: order++ });
    }
  }

  candidates.sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.order - b.order));

  const seen = new Set<string>();
  const out: string[] = [];
  for (const cand of candidates) {
    if (!isValidQuestion(cand.question, analysedText)) {
      continue;
    }
    const lower = cand.question.toLowerCase();
    if (seen.has(lower)) {
      continue;
    }
    seen.add(lower);
    out.push(cand.question);
    if (out.length >= 8) {
      break;
    }
  }

  return out;
}

function formatBriefPlainText(
  projectType: ProjectType,
  brief: readonly BriefField[],
  notApplicableFields: ReadonlySet<string>
): string {
  const lines = [`Project Brief (${projectType})`, ''];
  for (const field of brief) {
    const label = getFieldLabel(projectType, field.key);
    const value =
      notApplicableFields.has(field.key) && !field.editedByUser ? 'Not applicable' : field.value;
    lines.push(`${label}: ${value}`);
  }
  return lines.join('\n');
}

function mapRemoteErrorMessage(code: ApiErrorCode): string {
  switch (code) {
    case 'TIMEOUT':
      return 'The AI provider timed out after 20 seconds. You can retry or switch to rules-only mode.';
    case 'RATE_LIMITED':
      return 'The daily AI call cap was reached. Please fall back to rules-only mode.';
    case 'INVALID_OUTPUT':
      return 'The AI response failed strict quote/schema validation and was discarded. You can retry or use rules-only mode.';
    case 'INPUT_INVALID':
      return 'Request input was rejected by validation. Please review your text and try again.';
    case 'PROVIDER_ERROR':
    default:
      return 'The AI provider is currently unavailable. You can retry or fall back to rules-only mode.';
  }
}

export function App({ analyzeRemote = analyzeWithServer }: AppProps) {
  const [requestText, setRequestText] = useState('');
  const [projectTypeHint, setProjectTypeHint] = useState<ProjectType | 'auto'>('auto');
  const [mode, setMode] = useState<AnalysisMode>('rules');
  const [aiConsentChecked, setAiConsentChecked] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [activeItems, setActiveItems] = useState<Item[]>([]);
  const [briefState, setBriefState] = useState<BriefField[]>([]);
  const [notApplicableFields, setNotApplicableFields] = useState<Set<string>>(() => new Set());

  const [errorBanner, setErrorBanner] = useState<ErrorBannerState | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [pendingReanalyzeConfirm, setPendingReanalyzeConfirm] = useState(false);

  const [copiedQuestionIndex, setCopiedQuestionIndex] = useState<number | null>(null);
  const [copiedAllQuestions, setCopiedAllQuestions] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const hasUserEdits = useMemo(() => briefState.some((field) => field.editedByUser), [briefState]);

  const activeMissingFields = useMemo(() => {
    if (!result) {
      return [];
    }
    return computeMissingFields(result.projectType, activeItems);
  }, [result, activeItems]);

  const activeQuestions = useMemo(() => {
    if (!result) {
      return [];
    }
    return deriveQuestions(
      activeMissingFields,
      result.questions,
      notApplicableFields,
      result.originalRequest
    );
  }, [result, activeMissingFields, notApplicableFields]);

  const applyAnalysisResult = (next: AnalysisResult, fallbackMsg: string | null = null) => {
    setResult(next);
    setActiveItems(next.items);
    setBriefState(next.brief);
    setNotApplicableFields(new Set());
    setErrorBanner(null);
    setFallbackNotice(fallbackMsg);
    setPendingReanalyzeConfirm(false);
    setCopiedQuestionIndex(null);
    setCopiedAllQuestions(false);
    setCopiedBrief(false);
    setCopiedSummary(false);

    const confirmedCount = next.items.filter((i) => i.status === 'confirmed').length;
    const unclearCount = next.items.filter((i) => i.status === 'unclear').length;
    setLiveAnnouncement(
      `Analysis complete. ${confirmedCount} confirmed, ${unclearCount} unclear, ${next.missingFields.length} missing.`
    );
  };

  const runRulesOnlyAnalysis = (text: string, hint: ProjectType | undefined, fallbackMsg: string | null) => {
    try {
      const localResult = analyzeLocal(text, hint);
      applyAnalysisResult(localResult, fallbackMsg);
    } catch (err) {
      if (err instanceof InputValidationError) {
        setErrorBanner({
          code: err.code,
          message: err.message,
          canRetry: false,
          canFallbackToRules: false
        });
        setLiveAnnouncement(err.message);
      } else {
        setErrorBanner({
          code: 'INVALID_OUTPUT',
          message: 'Analysis failed validation and produced no partial result.',
          canRetry: true,
          canFallbackToRules: false
        });
        setLiveAnnouncement('Analysis failed validation.');
      }
    }
  };

  const executeAnalysis = async (forceRulesFallback = false) => {
    setErrorBanner(null);
    setPendingReanalyzeConfirm(false);

    try {
      sanitiseRequestText(requestText);
    } catch (err) {
      if (err instanceof InputValidationError) {
        setErrorBanner({
          code: err.code,
          message: err.message,
          canRetry: false,
          canFallbackToRules: false
        });
        setLiveAnnouncement(err.message);
      }
      return;
    }

    const hint = projectTypeHint === 'auto' ? undefined : projectTypeHint;

    if (mode === 'rules' || forceRulesFallback) {
      const msg = forceRulesFallback
        ? 'AI mode unavailable — fell back to deterministic rules-only analysis (local, no network).'
        : null;
      runRulesOnlyAnalysis(requestText, hint, msg);
      return;
    }

    if (!aiConsentChecked) {
      const consentMessage =
        'Please tick the consent checkbox before sending request text for AI-assisted analysis.';
      setErrorBanner({
        code: 'CONSENT_REQUIRED',
        message: consentMessage,
        canRetry: false,
        canFallbackToRules: true
      });
      setLiveAnnouncement(consentMessage);
      return;
    }

    setIsLoading(true);
    setLiveAnnouncement('Analysing request with AI-assisted mode…');

    try {
      const remoteResult = await analyzeRemote(requestText, hint);
      applyAnalysisResult(remoteResult, null);
    } catch (err) {
      const knownCode: ApiErrorCode =
        err instanceof ValidatorRejectionError
          ? 'INVALID_OUTPUT'
          : err instanceof Error &&
              (err.message === 'TIMEOUT' ||
                err.message === 'RATE_LIMITED' ||
                err.message === 'INVALID_OUTPUT' ||
                err.message === 'INPUT_INVALID' ||
                err.message === 'PROVIDER_ERROR')
            ? err.message
            : 'PROVIDER_ERROR';

      const msg = mapRemoteErrorMessage(knownCode);
      setErrorBanner({
        code: knownCode,
        message: msg,
        canRetry: knownCode !== 'RATE_LIMITED' && knownCode !== 'INPUT_INVALID',
        canFallbackToRules: true
      });
      setLiveAnnouncement(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnalyzeClick = () => {
    if (result && hasUserEdits) {
      setPendingReanalyzeConfirm(true);
      setLiveAnnouncement('Confirmation needed before overwriting your edited brief.');
      return;
    }
    void executeAnalysis(false);
  };

  const handleRemoveItem = (itemId: string) => {
    if (!result) {
      return;
    }
    const nextItems = activeItems.filter((item) => item.id !== itemId);
    setActiveItems(nextItems);
    const rebuiltBrief = buildBrief(result.projectType, nextItems);
    setBriefState((prev) => mergeBriefWithUserEdits(rebuiltBrief, prev));
    setLiveAnnouncement('Removed finding and updated brief.');
  };

  const handleToggleNotApplicable = (field: string) => {
    setNotApplicableFields((prev) => {
      const next = new Set(prev);
      if (next.has(field)) {
        next.delete(field);
      } else {
        next.add(field);
      }
      return next;
    });
  };

  const handleEditBriefField = (key: string, value: string) => {
    setBriefState((prev) =>
      prev.map((field) => (field.key === key ? { ...field, value, editedByUser: true } : field))
    );
  };

  const handleCopyBrief = async () => {
    if (!result) {
      return;
    }
    const text = formatBriefPlainText(result.projectType, briefState, notApplicableFields);
    const ok = await copyPlainText(text);
    if (ok) {
      setCopiedBrief(true);
      setCopiedSummary(false);
      setLiveAnnouncement('Brief copied to clipboard.');
    }
  };

  const handleCopySummary = async () => {
    if (!result) {
      return;
    }
    const briefText = formatBriefPlainText(result.projectType, briefState, notApplicableFields);
    const questionsBlock =
      activeQuestions.length > 0
        ? `\n\nClient Questions:\n${activeQuestions.map((q, idx) => `${idx + 1}. ${q}`).join('\n')}`
        : '';
    const ok = await copyPlainText(`${briefText}${questionsBlock}`);
    if (ok) {
      setCopiedSummary(true);
      setCopiedBrief(false);
      setLiveAnnouncement('Full brief and questions summary copied to clipboard.');
    }
  };

  const handleCopyQuestion = async (question: string, index: number) => {
    const ok = await copyPlainText(question);
    if (ok) {
      setCopiedQuestionIndex(index);
      setCopiedAllQuestions(false);
      setLiveAnnouncement(`Copied question ${index + 1}.`);
    }
  };

  const handleCopyAllQuestions = async () => {
    if (activeQuestions.length === 0) {
      return;
    }
    const text = activeQuestions.map((q, idx) => `${idx + 1}. ${q}`).join('\n');
    const ok = await copyPlainText(text);
    if (ok) {
      setCopiedAllQuestions(true);
      setCopiedQuestionIndex(null);
      setLiveAnnouncement('All questions copied to clipboard.');
    }
  };

  const handleLoadSample = (sample: SampleRequest) => {
    setRequestText(sample.text);
    setErrorBanner(null);
    setPendingReanalyzeConfirm(false);
    setLiveAnnouncement(`Loaded sample: ${sample.title}.`);
  };

  const handleReset = () => {
    setRequestText('');
    setProjectTypeHint('auto');
    setResult(null);
    setActiveItems([]);
    setBriefState([]);
    setNotApplicableFields(new Set());
    setErrorBanner(null);
    setFallbackNotice(null);
    setPendingReanalyzeConfirm(false);
    setCopiedQuestionIndex(null);
    setCopiedAllQuestions(false);
    setCopiedBrief(false);
    setCopiedSummary(false);
    setLiveAnnouncement('Cleared all request text and analysis results.');
  };

  const hasActiveState = requestText.length > 0 || result !== null || errorBanner !== null;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="app-header">
        <div className="brand-row">
          <svg
            className="brand-logo"
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
          >
            <rect width="64" height="64" rx="14" fill="#1D4ED8" />
            <rect x="14" y="12" width="28" height="36" rx="4" fill="#FFFFFF" />
            <rect x="20" y="20" width="16" height="3.5" rx="1.75" fill="#1D4ED8" />
            <rect x="20" y="27.5" width="12" height="3.5" rx="1.75" fill="#64748B" />
            <rect x="20" y="35" width="10" height="3.5" rx="1.75" fill="#94A3B8" />
            <circle cx="44" cy="44" r="12" fill="#059669" stroke="#FFFFFF" strokeWidth="3" />
            <path
              d="M38.8 44.2L42.3 47.6L49.4 40.5"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div>
            <h1 className="brand-title">{APP_NAME}</h1>
            <p className="brand-subtitle">
              Source-quoted freelance intake: extract only verified facts, flag gaps, and draft
              client questions.
            </p>
          </div>
        </div>

        <span
          className={mode === 'rules' ? 'mode-pill mode-pill-local' : 'mode-pill mode-pill-ai'}
        >
          {mode === 'rules' ? '● Rules-only (local)' : '● AI-assisted (opt-in)'}
        </span>
      </header>

      <main id="main-content">
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        <InputPanel
          requestText={requestText}
          projectTypeHint={projectTypeHint}
          mode={mode}
          aiConsentChecked={aiConsentChecked}
          isLoading={isLoading}
          hasActiveState={hasActiveState}
          onRequestTextChange={setRequestText}
          onProjectTypeHintChange={setProjectTypeHint}
          onModeChange={(nextMode) => {
            setMode(nextMode);
            setErrorBanner(null);
            if (nextMode === 'rules') {
              setAiConsentChecked(false);
            }
          }}
          onAiConsentChange={setAiConsentChecked}
          onLoadSample={handleLoadSample}
          onAnalyze={handleAnalyzeClick}
          onReset={handleReset}
        />

        {pendingReanalyzeConfirm ? (
          <div className="banner banner-warning" role="alert">
            <span>
              You have manual edits in the brief. Re-analysing will overwrite them. Continue?
            </span>
            <div className="banner-actions">
              <button
                type="button"
                className="btn btn-small btn-primary"
                onClick={() => {
                  void executeAnalysis(false);
                }}
              >
                Confirm re-analyse
              </button>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => setPendingReanalyzeConfirm(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {fallbackNotice ? (
          <div className="banner banner-warning" role="status">
            <span>{fallbackNotice}</span>
          </div>
        ) : null}

        {errorBanner ? (
          <div className="banner banner-error" role="alert">
            <span>{errorBanner.message}</span>
            <div className="banner-actions">
              {errorBanner.canRetry ? (
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => {
                    void executeAnalysis(false);
                  }}
                >
                  Retry
                </button>
              ) : null}
              {errorBanner.canFallbackToRules ? (
                <button
                  type="button"
                  className="btn btn-small btn-primary"
                  onClick={() => {
                    setMode('rules');
                    setAiConsentChecked(false);
                    void executeAnalysis(true);
                  }}
                >
                  Use rules-only fallback
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {!result ? (
          <section className="card empty-state" aria-labelledby="empty-heading">
            <h2 id="empty-heading" className="section-heading">
              No request analysed yet
            </h2>
            <p>
              Paste a single client request or load a sample above, then select{' '}
              <strong>Analyze</strong> to view source-quoted findings, an editable brief, and
              prioritised follow-up questions.
            </p>
          </section>
        ) : (
          <div className="workspace-grid">
            <HighlightedText
              originalRequest={result.originalRequest}
              items={activeItems}
              normalizedNotice={result.normalizedNotice}
            />

            <FindingsPanel
              projectType={result.projectType}
              items={activeItems}
              missingFields={activeMissingFields}
              removedCount={result.removedCount}
              notApplicableFields={notApplicableFields}
              onRemoveItem={handleRemoveItem}
              onToggleNotApplicable={handleToggleNotApplicable}
            />

            <BriefPanel
              projectType={result.projectType}
              brief={briefState}
              notApplicableFields={notApplicableFields}
              copiedBrief={copiedBrief}
              copiedSummary={copiedSummary}
              onEditField={handleEditBriefField}
              onCopyBrief={() => {
                void handleCopyBrief();
              }}
              onCopySummary={() => {
                void handleCopySummary();
              }}
            />

            <QuestionsPanel
              questions={activeQuestions}
              copiedIndex={copiedQuestionIndex}
              copiedAll={copiedAllQuestions}
              onCopyQuestion={(q, idx) => {
                void handleCopyQuestion(q, idx);
              }}
              onCopyAll={() => {
                void handleCopyAllQuestions();
              }}
            />
          </div>
        )}
      </main>

      <footer className="app-footer">
        <p>
          <strong>Active mode:</strong>{' '}
          {mode === 'rules'
            ? 'Rules-only (text stays in your browser; zero network requests are made).'
            : 'AI-assisted opt-in (when consented and analysed, text is sent to /api/analyze and NVIDIA NIM free tier).'}
        </p>
        <p>
          Nothing is saved by Clarify (in-memory only, no cookies or browser storage), and nothing is
          ever sent to a client automatically. Use synthetic or non-confidential text in this demo.
        </p>
      </footer>
      <SpeedInsights />
    </div>
  );
}

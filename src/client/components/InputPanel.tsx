import { MAX_REQUEST_LENGTH, SYNTHETIC_SAMPLES } from '../../shared/index.js';
import type { ProjectType, SampleRequest } from '../../shared/index.js';

export type AnalysisMode = 'rules' | 'ai';

export interface InputPanelProps {
  requestText: string;
  projectTypeHint: ProjectType | 'auto';
  mode: AnalysisMode;
  aiConsentChecked: boolean;
  isLoading: boolean;
  hasActiveState: boolean;
  onRequestTextChange: (next: string) => void;
  onProjectTypeHintChange: (next: ProjectType | 'auto') => void;
  onModeChange: (next: AnalysisMode) => void;
  onAiConsentChange: (checked: boolean) => void;
  onLoadSample: (sample: SampleRequest) => void;
  onAnalyze: () => void;
  onReset: () => void;
}

export function InputPanel({
  requestText,
  projectTypeHint,
  mode,
  aiConsentChecked,
  isLoading,
  hasActiveState,
  onRequestTextChange,
  onProjectTypeHintChange,
  onModeChange,
  onAiConsentChange,
  onLoadSample,
  onAnalyze,
  onReset
}: InputPanelProps) {
  const trimmedCount = requestText.trim().length;
  const isOverLimit = trimmedCount > MAX_REQUEST_LENGTH;
  const analyzeDisabled = isLoading || (mode === 'ai' && !aiConsentChecked);

  return (
    <section className="card input-section" aria-labelledby="input-heading">
      <h2 id="input-heading" className="sr-only">
        Client request input
      </h2>
      <div className="input-label-row">
        <label htmlFor="request-input" className="section-heading">
          Client message or email
        </label>
        <span
          id="request-char-count"
          className={isOverLimit ? 'char-counter char-counter-over' : 'char-counter'}
        >
          {trimmedCount} / {MAX_REQUEST_LENGTH}
        </span>
      </div>

      <textarea
        id="request-input"
        className="request-textarea"
        value={requestText}
        onChange={(event) => onRequestTextChange(event.target.value)}
        placeholder="Paste a client request here (up to 4,000 characters)..."
        aria-describedby="request-char-count request-hint"
        rows={4}
      />

      <div className="input-toolbar">
        <div className="sample-group" role="group" aria-label="Load sample request">
          <span className="toolbar-label">Samples:</span>
          {SYNTHETIC_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="btn btn-chip"
              onClick={() => onLoadSample(sample)}
              disabled={isLoading}
            >
              {sample.title}
            </button>
          ))}
        </div>
        <p id="request-hint" className="subtle-hint">
          Use synthetic or non-confidential text in this demo.
        </p>
      </div>

      <div className="controls-grid">
        <fieldset className="mode-fieldset">
          <legend className="sr-only">Analysis mode</legend>
          <div className="radio-row">
            <label
              className={mode === 'rules' ? 'radio-pill radio-pill-active' : 'radio-pill'}
              htmlFor="mode-rules"
            >
              <input
                id="mode-rules"
                type="radio"
                name="analysis-mode"
                value="rules"
                checked={mode === 'rules'}
                onChange={() => onModeChange('rules')}
              />
              <span>Rules-only (local)</span>
            </label>
            <label
              className={mode === 'ai' ? 'radio-pill radio-pill-active' : 'radio-pill'}
              htmlFor="mode-ai"
            >
              <input
                id="mode-ai"
                type="radio"
                name="analysis-mode"
                value="ai"
                checked={mode === 'ai'}
                onChange={() => onModeChange('ai')}
              />
              <span>AI-assisted (opt-in)</span>
            </label>
          </div>
        </fieldset>

        <div className="control-group">
          <label htmlFor="project-type-select" className="toolbar-label">
            Type
          </label>
          <select
            id="project-type-select"
            className="select-input"
            value={projectTypeHint}
            onChange={(event) =>
              onProjectTypeHintChange(event.target.value as ProjectType | 'auto')
            }
          >
            <option value="auto">Auto-detect</option>
            <option value="website">Website</option>
            <option value="app">App</option>
            <option value="design">Design</option>
            <option value="content">Content</option>
            <option value="other">Other</option>
          </select>

          <button
            type="button"
            className="btn"
            onClick={onReset}
            disabled={isLoading || !hasActiveState}
          >
            Clear / Reset
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onAnalyze}
            disabled={analyzeDisabled}
          >
            {isLoading ? 'Analysing…' : 'Analyze'}
          </button>
        </div>
      </div>

      {mode === 'ai' ? (
        <div className="consent-box">
          <label className="checkbox-label" htmlFor="ai-consent-checkbox">
            <input
              id="ai-consent-checkbox"
              type="checkbox"
              checked={aiConsentChecked}
              onChange={(event) => onAiConsentChange(event.target.checked)}
            />
            <span>My request text will be sent to NVIDIA NIM (free tier) for analysis.</span>
          </label>
          <p className="subtle-hint">
            Free-tier prompts may be used by NVIDIA to improve products; strict validation still
            runs on every result.
          </p>
        </div>
      ) : null}
    </section>
  );
}

import { getFieldLabel } from '../../shared/index';
import type { BriefField, ProjectType } from '../../shared/index';

export interface BriefPanelProps {
  projectType: ProjectType;
  brief: readonly BriefField[];
  notApplicableFields: ReadonlySet<string>;
  copiedBrief: boolean;
  copiedSummary: boolean;
  onEditField: (key: string, value: string) => void;
  onCopyBrief: () => void;
  onCopySummary: () => void;
}

export function BriefPanel({
  projectType,
  brief,
  notApplicableFields,
  copiedBrief,
  copiedSummary,
  onEditField,
  onCopyBrief,
  onCopySummary
}: BriefPanelProps) {
  return (
    <section className="card" aria-labelledby="brief-heading">
      <div className="panel-header">
        <h2 id="brief-heading" className="section-heading">
          Editable brief
        </h2>
        <div className="banner-actions">
          <button type="button" className="btn btn-small" onClick={onCopyBrief}>
            {copiedBrief ? 'Copied brief' : 'Copy brief'}
          </button>
          <button type="button" className="btn btn-small" onClick={onCopySummary}>
            {copiedSummary ? 'Copied summary' : 'Copy full summary'}
          </button>
        </div>
      </div>

      <ul className="brief-list">
        {brief.map((field) => {
          const isNa = notApplicableFields.has(field.key);
          const inputId = `brief-field-${field.key}`;
          const label = getFieldLabel(projectType, field.key);

          return (
            <li key={field.key} className="brief-card">
              <div className="brief-field-header">
                <label htmlFor={inputId} className="field-label">
                  {label}
                </label>
                <span
                  className={
                    field.status === 'confirmed'
                      ? 'status-badge status-confirmed'
                      : 'status-badge status-tbc'
                  }
                >
                  {field.status === 'confirmed' ? '✓ Confirmed' : '— To be confirmed'}
                </span>
              </div>

              <input
                id={inputId}
                type="text"
                className="brief-input"
                value={isNa && !field.editedByUser ? 'Not applicable' : field.value}
                onChange={(event) => onEditField(field.key, event.target.value)}
              />

              <div className="brief-meta">
                {field.editedByUser ? (
                  <span className="status-badge status-unclear">Edited by you</span>
                ) : null}
                {isNa ? <span>Marked not applicable</span> : null}
                {field.sourceItemIds.length > 0 ? (
                  <span>Quoted from {field.sourceItemIds.length} verified item(s)</span>
                ) : (
                  <span>Confirmed items only</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

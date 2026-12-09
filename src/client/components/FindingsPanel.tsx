import { getFieldLabel } from '../../shared/index';
import type { Item, MissingField, ProjectType } from '../../shared/index';

export interface FindingsPanelProps {
  projectType: ProjectType;
  items: readonly Item[];
  missingFields: readonly MissingField[];
  removedCount: number;
  notApplicableFields: ReadonlySet<string>;
  onRemoveItem: (itemId: string) => void;
  onToggleNotApplicable: (field: string) => void;
}

export function FindingsPanel({
  projectType,
  items,
  missingFields,
  removedCount,
  notApplicableFields,
  onRemoveItem,
  onToggleNotApplicable
}: FindingsPanelProps) {
  const confirmed = items.filter((item) => item.status === 'confirmed');
  const unclear = items.filter((item) => item.status === 'unclear');

  return (
    <section className="card" aria-labelledby="findings-heading">
      <div className="panel-header">
        <h2 id="findings-heading" className="section-heading">
          Findings ({projectType})
        </h2>
      </div>

      {removedCount > 0 ? (
        <div className="banner banner-warning" role="status">
          <span>
            {removedCount} unverified item{removedCount === 1 ? ' was' : 's were'} dropped because
            no unique source quote matched the text.
          </span>
        </div>
      ) : null}

      <div className="finding-group" aria-labelledby="confirmed-group-heading">
        <h3 id="confirmed-group-heading" className="finding-group-title">
          <span className="status-badge status-confirmed">✓ Confirmed</span>
          <span>({confirmed.length})</span>
        </h3>
        {confirmed.length === 0 ? (
          <p className="finding-reason">No confirmed items backed by unambiguous quotes yet.</p>
        ) : (
          <ul className="finding-list">
            {confirmed.map((item) => (
              <li key={item.id} className="finding-card">
                <div className="finding-top">
                  <span className="finding-label">{item.label}</span>
                  <button
                    type="button"
                    className="btn btn-small btn-danger-ghost"
                    onClick={() => onRemoveItem(item.id)}
                    aria-label={`Remove confirmed finding ${item.label}`}
                  >
                    Remove
                  </button>
                </div>
                {item.evidence.map((ev) => (
                  <blockquote key={`${item.id}-${ev.start}-${ev.end}`} className="finding-quote">
                    “{ev.quote}”
                  </blockquote>
                ))}
                <p className="finding-reason">{item.reason}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="finding-group" aria-labelledby="unclear-group-heading">
        <h3 id="unclear-group-heading" className="finding-group-title">
          <span className="status-badge status-unclear">? Unclear</span>
          <span>({unclear.length})</span>
        </h3>
        {unclear.length === 0 ? (
          <p className="finding-reason">No unclear or conflicting items flagged.</p>
        ) : (
          <ul className="finding-list">
            {unclear.map((item) => (
              <li key={item.id} className="finding-card">
                <div className="finding-top">
                  <div>
                    <span className="finding-label">{item.label}</span>{' '}
                    {item.conflict ? (
                      <span className="status-badge status-conflict">! Conflict</span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="btn btn-small btn-danger-ghost"
                    onClick={() => onRemoveItem(item.id)}
                    aria-label={`Remove unclear finding ${item.label}`}
                  >
                    Remove
                  </button>
                </div>
                {item.evidence.map((ev) => (
                  <blockquote key={`${item.id}-${ev.start}-${ev.end}`} className="finding-quote">
                    “{ev.quote}”
                  </blockquote>
                ))}
                <p className="finding-reason">{item.reason}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="finding-group" aria-labelledby="missing-group-heading">
        <h3 id="missing-group-heading" className="finding-group-title">
          <span className="status-badge status-missing">— Missing</span>
          <span>({missingFields.length})</span>
        </h3>
        {missingFields.length === 0 ? (
          <p className="finding-reason">All expected fields for this project type were found.</p>
        ) : (
          <ul className="finding-list">
            {missingFields.map((mf) => {
              const isNa = notApplicableFields.has(mf.field);
              const label = getFieldLabel(projectType, mf.field);
              return (
                <li key={mf.id} className="finding-card">
                  <div className="finding-top">
                    <div>
                      <span className="finding-label">{label}</span>{' '}
                      <span className="status-badge status-tbc">Priority {mf.priority}</span>
                      {isNa ? (
                        <>
                          {' '}
                          <span className="status-badge status-tbc">Not applicable</span>
                        </>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={() => onToggleNotApplicable(mf.field)}
                      aria-pressed={isNa}
                    >
                      {isNa ? 'Restore' : 'Mark not applicable'}
                    </button>
                  </div>
                  <p className="finding-reason">{mf.why}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

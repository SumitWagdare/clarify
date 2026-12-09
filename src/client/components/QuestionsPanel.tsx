export interface QuestionsPanelProps {
  questions: readonly string[];
  copiedIndex: number | null;
  copiedAll: boolean;
  onCopyQuestion: (question: string, index: number) => void;
  onCopyAll: () => void;
}

export function QuestionsPanel({
  questions,
  copiedIndex,
  copiedAll,
  onCopyQuestion,
  onCopyAll
}: QuestionsPanelProps) {
  return (
    <section className="card" aria-labelledby="questions-heading">
      <div className="panel-header">
        <h2 id="questions-heading" className="section-heading">
          Client questions ({questions.length})
        </h2>
        <button
          type="button"
          className="btn btn-small"
          onClick={onCopyAll}
          disabled={questions.length === 0}
        >
          {copiedAll ? 'Copied all' : 'Copy all'}
        </button>
      </div>

      {questions.length === 0 ? (
        <p className="finding-reason">
          No open questions right now — all active scope fields are confirmed or marked not
          applicable.
        </p>
      ) : (
        <ol className="question-list">
          {questions.map((question, idx) => (
            <li key={`${idx}-${question}`} className="question-card">
              <p className="question-text">
                {idx + 1}. {question}
              </p>
              <div className="question-actions">
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => onCopyQuestion(question, idx)}
                >
                  {copiedIndex === idx ? 'Copied' : 'Copy question'}
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

import type { Item } from '../../shared/index';

export interface HighlightedTextProps {
  originalRequest: string;
  items: readonly Item[];
  normalizedNotice?: string;
}

type HighlightKind = 'confirmed' | 'unclear' | 'conflict';

interface RangeSpan {
  start: number;
  end: number;
  kind: HighlightKind;
}

interface TextSegment {
  text: string;
  kind: HighlightKind | null;
  key: string;
}

function rankKind(kind: HighlightKind): number {
  if (kind === 'conflict') {
    return 3;
  }
  if (kind === 'unclear') {
    return 2;
  }
  return 1;
}

function mergeHighlightRanges(text: string, items: readonly Item[]): RangeSpan[] {
  const raw: RangeSpan[] = [];
  for (const item of items) {
    const kind: HighlightKind = item.conflict
      ? 'conflict'
      : item.status === 'confirmed'
        ? 'confirmed'
        : 'unclear';
    for (const ev of item.evidence) {
      if (
        ev.start >= 0 &&
        ev.end <= text.length &&
        ev.end > ev.start &&
        text.slice(ev.start, ev.end) === ev.quote
      ) {
        raw.push({ start: ev.start, end: ev.end, kind });
      }
    }
  }

  if (raw.length === 0) {
    return [];
  }

  raw.sort((a, b) => (a.start !== b.start ? a.start - b.start : a.end - b.end));

  const merged: RangeSpan[] = [];
  for (const span of raw) {
    const prev = merged[merged.length - 1];
    if (!prev || span.start >= prev.end) {
      merged.push({ ...span });
    } else {
      prev.end = Math.max(prev.end, span.end);
      if (rankKind(span.kind) > rankKind(prev.kind)) {
        prev.kind = span.kind;
      }
    }
  }

  return merged;
}

function buildSegments(text: string, ranges: readonly RangeSpan[]): TextSegment[] {
  if (ranges.length === 0) {
    return [{ text, kind: null, key: 'seg-0' }];
  }

  const segments: TextSegment[] = [];
  let cursor = 0;
  let index = 0;

  for (const range of ranges) {
    if (range.start > cursor) {
      segments.push({
        text: text.slice(cursor, range.start),
        kind: null,
        key: `seg-${index++}`
      });
    }
    segments.push({
      text: text.slice(range.start, range.end),
      kind: range.kind,
      key: `seg-${index++}`
    });
    cursor = range.end;
  }

  if (cursor < text.length) {
    segments.push({
      text: text.slice(cursor),
      kind: null,
      key: `seg-${index++}`
    });
  }

  return segments;
}

function markClassName(kind: HighlightKind): string {
  if (kind === 'conflict') {
    return 'mark-conflict';
  }
  if (kind === 'unclear') {
    return 'mark-unclear';
  }
  return 'mark-confirmed';
}

function markTitle(kind: HighlightKind): string {
  if (kind === 'conflict') {
    return 'Conflicting statement';
  }
  if (kind === 'unclear') {
    return 'Unclear statement';
  }
  return 'Confirmed statement';
}

export function HighlightedText({
  originalRequest,
  items,
  normalizedNotice
}: HighlightedTextProps) {
  const ranges = mergeHighlightRanges(originalRequest, items);
  const segments = buildSegments(originalRequest, ranges);

  return (
    <section className="card" aria-labelledby="original-heading">
      <div className="panel-header">
        <h2 id="original-heading" className="section-heading">
          Original as analysed
        </h2>
      </div>

      {normalizedNotice ? (
        <div className="banner banner-info" role="status">
          <span>{normalizedNotice}</span>
        </div>
      ) : null}

      <div className="original-text-box" data-testid="original-text-display">
        {segments.map((seg) =>
          seg.kind ? (
            <mark key={seg.key} className={markClassName(seg.kind)} title={markTitle(seg.kind)}>
              {seg.text}
            </mark>
          ) : (
            <span key={seg.key}>{seg.text}</span>
          )
        )}
      </div>

      <div className="legend-row" aria-label="Highlight legend">
        <span className="status-badge status-confirmed">✓ Confirmed</span>
        <span className="status-badge status-unclear">? Unclear</span>
        <span className="status-badge status-conflict">! Conflict</span>
      </div>
    </section>
  );
}

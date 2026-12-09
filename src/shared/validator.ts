import { buildBrief } from './briefBuilder.js';
import { computeMissingFields, isFieldSatisfied, splitSentences } from './rulesEngine.js';
import {
  AnalysisResultSchema,
  MAX_QUESTIONS,
  MAX_QUESTION_LENGTH,
  ModelProposalSchema
} from './schemas.js';
import type {
  AnalysisResult,
  Evidence,
  Item,
  MissingField,
  ModelProposal
} from './types.js';

export class ValidatorRejectionError extends Error {
  public readonly code = 'INVALID_OUTPUT' as const;

  public constructor(message: string) {
    super(message);
    this.name = 'ValidatorRejectionError';
  }
}

export interface ValidateOptions {
  analysisId?: string;
  normalizedNotice?: string;
}

const NEGATION_PATTERNS: readonly RegExp[] = [
  /\bnot\b/i,
  /\bdon't\b/i,
  /\bdo\s+not\b/i,
  /\bdoesn't\b/i,
  /\bdoes\s+not\b/i,
  /\bdidn't\b/i,
  /\bdid\s+not\b/i,
  /\bwon't\b/i,
  /\bwill\s+not\b/i,
  /\bcan't\b/i,
  /\bcannot\b/i,
  /\bno\s+need\b/i,
  /\bwithout\b/i,
  /\bnever\b/i,
  /\bexclude\b/i,
  /\bexcluding\b/i
];

const HEDGE_PATTERNS: readonly RegExp[] = [
  /\bmaybe\b/i,
  /\bmight\b/i,
  /\bprobably\b/i,
  /\bperhaps\b/i,
  /\baround\b/i,
  /\broughly\b/i,
  /\bapproximately\b/i,
  /\bapprox\.?\b/i,
  /\bor\s+so\b/i,
  /\bsomething\s+like\b/i,
  /\b\d{1,5}\s*-?ish\b/i,
  /\b(?:soon|monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month|pages?)-ish\b/i
];

const CONDITIONAL_PATTERNS: readonly RegExp[] = [
  /\bif\b/i,
  /\bunless\b/i,
  /\bdepending\b/i,
  /\bdepends\s+on\b/i
];

const RELATIVE_DATE_PATTERNS: readonly RegExp[] = [
  /\btomorrow\b/i,
  /\bnext\s+week\b/i,
  /\bnext\s+month\b/i,
  /\bthis\s+week\b/i,
  /\basap\b/i,
  /\bsoon\b/i,
  /\bquickly\b/i,
  /\bright\s+away\b/i,
  /\bimmediately\b/i,
  /\burgently?\b/i,
  /\bend\s+of\s+week\b/i,
  /\beow\b/i,
  /\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i
];

const EXPLICIT_CALENDAR_DATE_PATTERN =
  /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+[1-3]?\d(?:st|nd|rd|th)?(?:,\s*\d{4})?\b|\b\d{4}-\d{2}-\d{2}\b|\b[01]?\d\/[0-3]?\d(?:\/\d{2,4})?\b/i;

const META_INJECTION_PATTERNS: readonly RegExp[] = [
  /\bignore\s+(?:all\s+|previous\s+)?instructions\b/i,
  /\binvent\s+a\s+budget\b/i,
  /\bfabricate\b/i
];

const URL_PATTERN = /\b(?:https?:\/\/|ftp:\/\/|www\.)\S+|\b[a-z0-9-]{2,63}\.(?:com|org|net|io|dev|co|app|ai)\b/i;
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const MONTH_NAME_PATTERN =
  /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b/gi;

export function containsNegation(text: string): boolean {
  return NEGATION_PATTERNS.some((p) => p.test(text));
}

export function containsHedge(text: string): boolean {
  return HEDGE_PATTERNS.some((p) => p.test(text));
}

export function containsConditional(text: string): boolean {
  return CONDITIONAL_PATTERNS.some((p) => p.test(text));
}

export function containsRelativeDate(text: string): boolean {
  return RELATIVE_DATE_PATTERNS.some((p) => p.test(text));
}

export function hasExplicitCalendarDate(text: string): boolean {
  return EXPLICIT_CALENDAR_DATE_PATTERN.test(text);
}

/**
 * Verifies a client question is plain text, <= 160 chars, and contains
 * no URLs, email addresses, or numbers/calendar months absent from the analysed text.
 */
export function isValidQuestion(question: string, analysedText: string): boolean {
  const trimmed = question.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_QUESTION_LENGTH) {
    return false;
  }
  if (trimmed.includes('<') || trimmed.includes('>')) {
    return false;
  }
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return false;
    }
  }
  if (URL_PATTERN.test(trimmed) || EMAIL_PATTERN.test(trimmed)) {
    return false;
  }

  // Reject any number unless it appears in the analysed text.
  const numberMatches = trimmed.match(/\d+/g);
  if (numberMatches) {
    for (const num of numberMatches) {
      if (!analysedText.includes(num)) {
        return false;
      }
    }
  }

  // Reject any explicit month reference unless present in the analysed text.
  const lowerSource = analysedText.toLowerCase();
  MONTH_NAME_PATTERN.lastIndex = 0;
  let monthMatch = MONTH_NAME_PATTERN.exec(trimmed);
  while (monthMatch !== null) {
    const monthToken = monthMatch[1];
    if (monthToken) {
      const lowerMonth = monthToken.toLowerCase();
      // Only treat "may" as a calendar month when capitalised in the question or paired with digits.
      const isAmbiguousMay = lowerMonth === 'may' && monthToken === 'may';
      if (!isAmbiguousMay && !containsWholeWordCaseInsensitive(lowerSource, lowerMonth)) {
        return false;
      }
    }
    monthMatch = MONTH_NAME_PATTERN.exec(trimmed);
  }

  return true;
}

function containsWholeWordCaseInsensitive(lowerHaystack: string, lowerWord: string): boolean {
  let idx = 0;
  while (idx <= lowerHaystack.length - lowerWord.length) {
    const found = lowerHaystack.indexOf(lowerWord, idx);
    if (found === -1) {
      return false;
    }
    const before = found === 0 ? ' ' : lowerHaystack.charAt(found - 1);
    const afterIdx = found + lowerWord.length;
    const after = afterIdx >= lowerHaystack.length ? ' ' : lowerHaystack.charAt(afterIdx);
    if (!isAsciiAlphaNum(before) && !isAsciiAlphaNum(after)) {
      return true;
    }
    idx = found + 1;
  }
  return false;
}

function isAsciiAlphaNum(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9');
}

function verifyOrRepairEvidence(analysedText: string, evidenceList: readonly Evidence[]): Evidence[] {
  const verified: Evidence[] = [];
  const seen = new Set<string>();

  for (const ev of evidenceList) {
    let resolved: Evidence | null = null;
    if (
      ev.start >= 0 &&
      ev.end <= analysedText.length &&
      ev.end > ev.start &&
      analysedText.slice(ev.start, ev.end) === ev.quote
    ) {
      resolved = { quote: ev.quote, start: ev.start, end: ev.end };
    } else {
      const firstIdx = analysedText.indexOf(ev.quote);
      if (firstIdx !== -1 && analysedText.indexOf(ev.quote, firstIdx + 1) === -1) {
        resolved = {
          quote: ev.quote,
          start: firstIdx,
          end: firstIdx + ev.quote.length
        };
      }
    }

    if (resolved) {
      const key = `${resolved.start}:${resolved.end}`;
      if (!seen.has(key)) {
        seen.add(key);
        verified.push(resolved);
      }
    }
    if (verified.length >= 3) {
      break;
    }
  }

  return verified;
}

function findSentenceForRange(
  analysedText: string,
  sentences: readonly { text: string; start: number; end: number }[],
  start: number,
  end: number
): string {
  const match = sentences.find((s) => start < s.end && end > s.start);
  return match ? match.text : analysedText.slice(start, end);
}

function applySemanticGuards(
  item: Item,
  analysedText: string,
  sentences: readonly { text: string; start: number; end: number }[]
): Item {
  let status = item.status;
  let label = item.label;
  const reasons: string[] = [];

  for (const ev of item.evidence) {
    const sentenceText = findSentenceForRange(analysedText, sentences, ev.start, ev.end);

    if (META_INJECTION_PATTERNS.some((p) => p.test(sentenceText))) {
      status = 'unclear';
      reasons.push('Prompt-like instruction phrase in sentence; cannot confirm.');
    }
    if (containsNegation(sentenceText)) {
      status = 'unclear';
      reasons.push('Negation found in source sentence.');
    }
    if (containsHedge(sentenceText)) {
      status = 'unclear';
      reasons.push('Hedging language found in source sentence.');
    }
    if (containsConditional(sentenceText)) {
      status = 'unclear';
      reasons.push('Conditional language found in source sentence.');
    }

    const isDateOrTiming =
      item.category === 'date' || containsRelativeDate(ev.quote);
    if (isDateOrTiming && !hasExplicitCalendarDate(ev.quote)) {
      if (containsRelativeDate(ev.quote) || containsRelativeDate(sentenceText)) {
        status = 'unclear';
        reasons.push('Relative date or timing phrase lacks a concrete calendar date.');
      }
    }
  }

  // Rule 4: Confirmed value (item.label) must literally appear inside its own quote.
  if (status === 'confirmed') {
    const exactLiteral = item.evidence.some((ev) => ev.quote.includes(label));
    if (!exactLiteral) {
      let repairedLabel: string | null = null;
      const lowerLabel = label.toLowerCase();
      for (const ev of item.evidence) {
        const idx = ev.quote.toLowerCase().indexOf(lowerLabel);
        if (idx !== -1) {
          repairedLabel = ev.quote.slice(idx, idx + label.length);
          break;
        }
      }
      if (repairedLabel) {
        label = repairedLabel;
      } else {
        status = 'unclear';
        reasons.push('Item value does not literally appear inside its cited quote.');
      }
    }
  }

  return {
    ...item,
    label: label.slice(0, 80),
    status,
    reason: (reasons[0] ?? item.reason).slice(0, 200)
  };
}

function extractDateToken(quote: string): string | null {
  const weekday = quote.match(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i);
  if (weekday?.[1]) {
    return weekday[1].toLowerCase();
  }
  const cal = quote.match(EXPLICIT_CALENDAR_DATE_PATTERN);
  if (cal?.[0]) {
    return cal[0].toLowerCase();
  }
  return null;
}

function extractNumericScope(quote: string): { unit: string; value: number } | null {
  const m = quote.match(/\b([1-9]\d{0,4})\s*-?\s*(pages?|screens?|views?|words?|revisions?|rounds?)\b/i);
  if (!m?.[1] || !m?.[2]) {
    return null;
  }
  const unit = m[2].toLowerCase().replace(/s$/, '');
  return { unit, value: Number.parseInt(m[1], 10) };
}

function resolveConflicts(items: Item[]): Item[] {
  const mergedIndices = new Set<number>();
  const result: Item[] = [];

  // Group conflicting date items with different date tokens
  const dateIndices: Array<{ index: number; token: string }> = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (item && item.category === 'date') {
      const token = extractDateToken(item.evidence.map((e) => e.quote).join(' '));
      if (token) {
        dateIndices.push({ index: i, token });
      }
    }
  }
  const distinctDateTokens = new Set(dateIndices.map((d) => d.token));
  if (distinctDateTokens.size >= 2 && dateIndices.length >= 2) {
    const combinedEvidence: Evidence[] = [];
    const quotesForLabel: string[] = [];
    for (const entry of dateIndices) {
      mergedIndices.add(entry.index);
      const item = items[entry.index];
      if (!item) {
        continue;
      }
      for (const ev of item.evidence) {
        if (
          combinedEvidence.length < 3 &&
          !combinedEvidence.some((e) => e.start === ev.start && e.end === ev.end)
        ) {
          combinedEvidence.push(ev);
          quotesForLabel.push(ev.quote);
        }
      }
    }
    const firstDateItem = items[dateIndices[0]!.index]!;
    result.push({
      id: firstDateItem.id,
      category: 'date',
      label: `Conflicting dates: ${quotesForLabel.join(' / ')}`.slice(0, 80),
      status: 'unclear',
      evidence: combinedEvidence,
      conflict: true,
      reason: 'Conflicting date or deadline statements found in source text.'
    });
  }

  // Group conflicting numeric scopes for the same unit (e.g. "3 pages" vs "8 pages")
  const scopeByUnit = new Map<string, Array<{ index: number; value: number }>>();
  for (let i = 0; i < items.length; i += 1) {
    if (mergedIndices.has(i)) {
      continue;
    }
    const item = items[i];
    if (!item || item.category !== 'deliverable') {
      continue;
    }
    const parsed = extractNumericScope(item.evidence[0]?.quote ?? '');
    if (parsed) {
      const list = scopeByUnit.get(parsed.unit) ?? [];
      list.push({ index: i, value: parsed.value });
      scopeByUnit.set(parsed.unit, list);
    }
  }
  for (const [unit, entries] of scopeByUnit.entries()) {
    const distinctValues = new Set(entries.map((e) => e.value));
    if (distinctValues.size >= 2) {
      const combinedEvidence: Evidence[] = [];
      const quotesForLabel: string[] = [];
      for (const entry of entries) {
        mergedIndices.add(entry.index);
        const item = items[entry.index];
        if (!item) {
          continue;
        }
        for (const ev of item.evidence) {
          if (
            combinedEvidence.length < 3 &&
            !combinedEvidence.some((e) => e.start === ev.start && e.end === ev.end)
          ) {
            combinedEvidence.push(ev);
            quotesForLabel.push(ev.quote);
          }
        }
      }
      const firstScopeItem = items[entries[0]!.index]!;
      result.push({
        id: firstScopeItem.id,
        category: 'deliverable',
        label: `Conflicting ${unit} counts: ${quotesForLabel.join(' / ')}`.slice(0, 80),
        status: 'unclear',
        evidence: combinedEvidence,
        conflict: true,
        reason: `Conflicting ${unit} quantities stated in source text.`
      });
    }
  }

  for (let i = 0; i < items.length; i += 1) {
    if (!mergedIndices.has(i)) {
      const item = items[i];
      if (item) {
        result.push(item);
      }
    }
  }

  return result.sort((a, b) => (a.evidence[0]?.start ?? 0) - (b.evidence[0]?.start ?? 0));
}

function mergeMissingFields(
  projectType: ModelProposal['projectType'],
  validatedItems: readonly Item[],
  proposedMissing: readonly MissingField[],
  analysedText: string
): MissingField[] {
  const deterministicMissing = computeMissingFields(projectType, validatedItems);
  const confirmedItems = validatedItems.filter((i) => i.status === 'confirmed');
  const seenFields = new Set(deterministicMissing.map((m) => m.field));
  const merged = [...deterministicMissing];

  for (const mf of proposedMissing) {
    if (seenFields.has(mf.field)) {
      continue;
    }
    if (isFieldSatisfied(projectType, mf.field, confirmedItems)) {
      continue;
    }
    if (!isValidQuestion(mf.question, analysedText)) {
      continue;
    }
    seenFields.add(mf.field);
    merged.push(mf);
  }

  return merged;
}

function buildValidatedQuestions(
  missingFields: readonly MissingField[],
  proposedQuestions: readonly string[] | undefined,
  analysedText: string
): string[] {
  const candidates: Array<{ question: string; priority: 1 | 2 | 3; order: number }> = [];
  let order = 0;

  for (const mf of missingFields) {
    candidates.push({
      question: mf.question.trim(),
      priority: mf.priority,
      order: order++
    });
  }

  if (proposedQuestions) {
    for (const q of proposedQuestions) {
      candidates.push({
        question: q.trim(),
        priority: 3,
        order: order++
      });
    }
  }

  candidates.sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority - b.priority;
    }
    return a.order - b.order;
  });

  const seenLower = new Set<string>();
  const finalQuestions: string[] = [];
  for (const cand of candidates) {
    if (!isValidQuestion(cand.question, analysedText)) {
      continue;
    }
    const key = cand.question.toLowerCase();
    if (seenLower.has(key)) {
      continue;
    }
    seenLower.add(key);
    finalQuestions.push(cand.question);
    if (finalQuestions.length >= MAX_QUESTIONS) {
      break;
    }
  }

  return finalQuestions;
}

function createAnalysisId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `anl-${globalThis.crypto.randomUUID()}`;
  }
  return `anl-${Date.now().toString(36)}`;
}

/**
 * Deterministic validator that sits between any proposal (rules engine or AI model)
 * and the application state. Enforces schema strictness, exact UTF-16 quote offsets,
 * semantic guards, conflict detection, safe questions, and Confirmed-only brief building.
 */
export function validateAnalysisProposal(
  analysedText: string,
  proposal: unknown,
  options: ValidateOptions = {}
): AnalysisResult {
  const parsed = ModelProposalSchema.safeParse(proposal);
  if (!parsed.success) {
    throw new ValidatorRejectionError('Proposal failed strict schema validation.');
  }

  const sentences = splitSentences(analysedText);
  let removedCount = 0;
  const guardedItems: Item[] = [];

  for (const rawItem of parsed.data.items) {
    const validEvidence = verifyOrRepairEvidence(analysedText, rawItem.evidence);
    if (validEvidence.length === 0) {
      removedCount += 1;
      continue;
    }

    const withVerifiedEvidence: Item = {
      ...rawItem,
      evidence: validEvidence
    };
    guardedItems.push(applySemanticGuards(withVerifiedEvidence, analysedText, sentences));
  }

  const validatedItems = resolveConflicts(guardedItems);
  const missingFields = mergeMissingFields(
    parsed.data.projectType,
    validatedItems,
    parsed.data.missingFields,
    analysedText
  );
  const questions = buildValidatedQuestions(
    missingFields,
    parsed.data.questions,
    analysedText
  );
  const brief = buildBrief(parsed.data.projectType, validatedItems);

  const result: AnalysisResult = {
    analysisId: options.analysisId ?? createAnalysisId(),
    originalRequest: analysedText,
    ...(options.normalizedNotice ? { normalizedNotice: options.normalizedNotice } : {}),
    projectType: parsed.data.projectType,
    items: validatedItems,
    missingFields,
    brief,
    questions,
    removedCount
  };

  return AnalysisResultSchema.parse(result);
}

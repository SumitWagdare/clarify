import { MAX_REQUEST_LENGTH, MIN_REQUEST_LENGTH } from './schemas.js';
import type { SanitisedInput } from './types.js';

export type SanitiseErrorCode = 'INPUT_NOT_STRING' | 'INPUT_BLANK' | 'INPUT_OVER_LIMIT';

export class InputValidationError extends Error {
  public readonly code: SanitiseErrorCode;

  public constructor(code: SanitiseErrorCode, message: string) {
    super(message);
    this.name = 'InputValidationError';
    this.code = code;
  }
}

/**
 * Checks whether a UTF-16 code unit is a disallowed zero-width, bidi-control,
 * or non-whitespace control character. Preserves `\n` (0x0A) and `\t` (0x09).
 */
function isStrippedControlOrInvisible(code: number): boolean {
  // C0 control chars except \t (0x09) and \n (0x0A)
  if (code <= 0x08 || code === 0x0b || code === 0x0c || (code >= 0x0e && code <= 0x1f)) {
    return true;
  }
  // DEL and C1 control chars
  if (code >= 0x7f && code <= 0x9f) {
    return true;
  }
  // Soft hyphen, Arabic letter mark, Mongolian vowel separator
  if (code === 0x00ad || code === 0x061c || code === 0x180e) {
    return true;
  }
  // Zero-width spaces, joiners, LTR/RTL marks
  if (code >= 0x200b && code <= 0x200f) {
    return true;
  }
  // Bidi embedding/override & word joiner / invisible chars
  if ((code >= 0x202a && code <= 0x202e) || (code >= 0x2060 && code <= 0x2069)) {
    return true;
  }
  // BOM / zero-width no-break space
  if (code === 0xfeff) {
    return true;
  }
  return false;
}

function stripDisallowedCharacters(input: string): { result: string; strippedAny: boolean } {
  const parts: string[] = [];
  let strippedAny = false;
  let segmentStart = 0;

  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (isStrippedControlOrInvisible(code)) {
      if (i > segmentStart) {
        parts.push(input.slice(segmentStart, i));
      }
      strippedAny = true;
      segmentStart = i + 1;
    }
  }

  if (!strippedAny) {
    return { result: input, strippedAny: false };
  }
  if (segmentStart < input.length) {
    parts.push(input.slice(segmentStart));
  }
  return { result: parts.join(''), strippedAny: true };
}

function normalizeLineEndings(input: string): { result: string; changed: boolean } {
  if (!input.includes('\r')) {
    return { result: input, changed: false };
  }
  const out: string[] = [];
  let segmentStart = 0;
  for (let i = 0; i < input.length; i += 1) {
    if (input.charCodeAt(i) === 0x0d) {
      if (i > segmentStart) {
        out.push(input.slice(segmentStart, i));
      }
      out.push('\n');
      if (i + 1 < input.length && input.charCodeAt(i + 1) === 0x0a) {
        i += 1;
      }
      segmentStart = i + 1;
    }
  }
  if (segmentStart < input.length) {
    out.push(input.slice(segmentStart));
  }
  return { result: out.join(''), changed: true };
}

/**
 * Validates and cleans pasted request text:
 * - Requires string with 1..4000 characters after trim
 * - Normalises to Unicode NFC
 * - Converts CRLF / CR line endings to LF (\n)
 * - Strips zero-width, bidi-control, and non-\n/\t control characters
 */
export function sanitiseRequestText(raw: unknown): SanitisedInput {
  if (typeof raw !== 'string') {
    throw new InputValidationError(
      'INPUT_NOT_STRING',
      'Request text must be a plain text string.'
    );
  }

  const trimmed = raw.trim();
  if (trimmed.length < MIN_REQUEST_LENGTH) {
    throw new InputValidationError(
      'INPUT_BLANK',
      'Please paste a client request (1 to 4,000 characters) before analysing.'
    );
  }
  if (trimmed.length > MAX_REQUEST_LENGTH) {
    throw new InputValidationError(
      'INPUT_OVER_LIMIT',
      `Request is ${trimmed.length} characters, which exceeds the ${MAX_REQUEST_LENGTH.toLocaleString('en-US')}-character limit.`
    );
  }

  // Detect BOM even when .trim() stripped a leading/trailing U+FEFF.
  const hadOuterBom = raw.includes('\uFEFF');

  const { result: withoutHidden, strippedAny } = stripDisallowedCharacters(trimmed);
  const { result: withLf, changed: lineEndingsChanged } = normalizeLineEndings(withoutHidden);
  const nfc = withLf.normalize('NFC');
  const nfcChanged = nfc !== withLf;
  const finalTrimmed = nfc.trim();

  if (finalTrimmed.length < MIN_REQUEST_LENGTH) {
    throw new InputValidationError(
      'INPUT_BLANK',
      'Request contains no visible text after removing hidden control characters.'
    );
  }

  const wasNormalized = hadOuterBom || strippedAny || lineEndingsChanged || nfcChanged;

  if (wasNormalized) {
    const reasons: string[] = [];
    if (hadOuterBom || strippedAny) {
      reasons.push('hidden or control characters removed');
    }
    if (lineEndingsChanged) {
      reasons.push('line endings standardised');
    }
    if (nfcChanged) {
      reasons.push('Unicode NFC normalised');
    }
    return {
      analysedText: finalTrimmed,
      wasNormalized: true,
      normalizedNotice: `Original text was cleaned before analysis (${reasons.join(', ')}).`
    };
  }

  return {
    analysedText: finalTrimmed,
    wasNormalized: false
  };
}

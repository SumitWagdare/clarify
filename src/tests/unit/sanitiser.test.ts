import { describe, expect, it } from 'vitest';
import { InputValidationError, sanitiseRequestText } from '../../shared/sanitiser';

describe('M2 sanitiser', () => {
  it('rejects non-strings, blank inputs, and inputs over 4000 characters', () => {
    expect(() => sanitiseRequestText(123)).toThrow(InputValidationError);
    expect(() => sanitiseRequestText('   \n\t  ')).toThrow(/blank|paste a client request/i);

    const overLimit = 'a'.repeat(4001);
    expect(() => sanitiseRequestText(overLimit)).toThrow(/4,000-character limit/);

    const exactLimit = `  ${'a'.repeat(4000)}  `;
    expect(sanitiseRequestText(exactLimit).analysedText.length).toBe(4000);
  });

  it('normalises Unicode NFC, converts CRLF/CR to LF, and strips hidden characters', () => {
    const decomposed = 'Cafe\u0301\r\nBuild \u200Ba \u202Ewebsite\u202C\u0007 today.\r';
    const result = sanitiseRequestText(decomposed);

    expect(result.wasNormalized).toBe(true);
    expect(result.normalizedNotice).toBeTruthy();
    expect(result.analysedText).toBe('Café\nBuild a website today.');
    expect(result.analysedText.includes('\u200B')).toBe(false);
    expect(result.analysedText.includes('\u202E')).toBe(false);
    expect(result.analysedText.includes('\r')).toBe(false);
  });

  it('preserves tabs and newlines and omits normalizedNotice on already clean input', () => {
    const clean = 'Build a modern website quickly.\n\tInclude pricing.';
    const result = sanitiseRequestText(clean);
    expect(result.wasNormalized).toBe(false);
    expect(result.normalizedNotice).toBeUndefined();
    expect(result.analysedText).toBe(clean);
  });

  it('rejects text that becomes empty after stripping zero-width/control characters', () => {
    expect(() => sanitiseRequestText('\u200B\u200C\u200D\uFEFF')).toThrow(InputValidationError);
  });
});

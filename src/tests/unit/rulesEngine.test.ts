import { describe, expect, it } from 'vitest';
import { runRulesEngine } from '../../shared/rulesEngine';
import { sanitiseRequestText } from '../../shared/sanitiser';

describe('M2 rules engine', () => {
  it('handles Golden input with exact UTF-16 offsets', () => {
    const text = 'Build a modern website quickly.';
    const out = runRulesEngine(text);

    expect(out.projectType).toBe('website');
    const websiteItem = out.items.find((i) => i.evidence[0]?.quote === 'website');
    const modernItem = out.items.find((i) => i.evidence[0]?.quote === 'modern');
    const quicklyItem = out.items.find((i) => i.evidence[0]?.quote === 'quickly');

    expect(websiteItem).toMatchObject({
      category: 'deliverable',
      status: 'confirmed',
      evidence: [{ quote: 'website', start: 15, end: 22 }]
    });
    expect(modernItem).toMatchObject({
      status: 'unclear',
      evidence: [{ quote: 'modern', start: 8, end: 14 }]
    });
    expect(quicklyItem).toMatchObject({
      status: 'unclear',
      evidence: [{ quote: 'quickly', start: 23, end: 30 }]
    });

    const missingFieldNames = out.missingFields.map((m) => m.field);
    expect(missingFieldNames).toEqual(
      expect.arrayContaining([
        'pages',
        'features',
        'content_owner',
        'deadline',
        'acceptance_criteria'
      ])
    );
  });

  it('handles Partial input without inventing features or acceptance criteria', () => {
    const text = "Build a 3-page portfolio in React by May 15; I'll provide photos.";
    const out = runRulesEngine(text);

    expect(out.projectType).toBe('website');
    const confirmedQuotes = out.items
      .filter((i) => i.status === 'confirmed')
      .map((i) => i.evidence[0]?.quote);

    expect(confirmedQuotes).toEqual(
      expect.arrayContaining(['3-page', 'portfolio', 'React', 'May 15', "I'll provide photos"])
    );
    expect(out.missingFields.map((m) => m.field)).toEqual(
      expect.arrayContaining(['features', 'acceptance_criteria'])
    );
    expect(out.missingFields.map((m) => m.field)).not.toContain('deadline');
    expect(out.missingFields.map((m) => m.field)).not.toContain('pages');
    expect(out.missingFields.map((m) => m.field)).not.toContain('content_owner');
  });

  it('preserves real details in a detailed request without marking everything Missing', () => {
    const text =
      'Build a 5-page website using Next.js with a contact form and pricing table. Sarah will supply copy and photos. Deadline May 20, 2026. Hosting on Vercel. Acceptance criteria: passes WCAG AA checks.';
    const out = runRulesEngine(text);

    expect(out.missingFields).toHaveLength(0);
    expect(out.items.filter((i) => i.status === 'confirmed').length).toBeGreaterThanOrEqual(6);
  });

  it('handles noisy inputs (typos, bullets, fragments, line breaks) cleanly', () => {
    const text = '- need webiste??\n  - contct form maybe\n- 4 pages\n-- launch: June 2';
    const out = runRulesEngine(text);
    for (const item of out.items) {
      for (const ev of item.evidence) {
        expect(text.slice(ev.start, ev.end)).toBe(ev.quote);
      }
    }
  });

  it('keeps exact UTF-16 slice offsets around emojis and accented characters', () => {
    const raw = '🚀 Build a café website 🎨 with 4 pages by July 10.';
    const { analysedText } = sanitiseRequestText(raw);
    const out = runRulesEngine(analysedText);

    const website = out.items.find((i) => i.evidence[0]?.quote === 'website');
    const pages = out.items.find((i) => i.evidence[0]?.quote === '4 pages');
    const date = out.items.find((i) => i.evidence[0]?.quote === 'July 10');

    expect(website).toBeDefined();
    expect(pages).toBeDefined();
    expect(date).toBeDefined();
    for (const item of out.items) {
      for (const ev of item.evidence) {
        expect(analysedText.slice(ev.start, ev.end)).toBe(ev.quote);
      }
    }
  });

  it('finishes adversarial 4000-character inputs well under 200ms (ReDoS safety)', () => {
    const adversarialInputs = [
      'a'.repeat(4000),
      'May '.repeat(1000).slice(0, 4000),
      'I will provide '.repeat(260).slice(0, 4000),
      `${'1234-'.repeat(799)}pages`
    ];

    for (const input of adversarialInputs) {
      const startMs = performance.now();
      runRulesEngine(input);
      const elapsedMs = performance.now() - startMs;
      expect(elapsedMs).toBeLessThan(200);
    }
  });

  it('extracts informal store and booking features with exact slice offsets', () => {
    const text = 'Need an online store with appointment booking and google maps.';
    const out = runRulesEngine(text);
    const quotes = out.items.filter((i) => i.status === 'confirmed').map((i) => i.evidence[0]?.quote);
    expect(quotes).toEqual(
      expect.arrayContaining(['online store', 'appointment booking', 'google maps'])
    );
  });
});

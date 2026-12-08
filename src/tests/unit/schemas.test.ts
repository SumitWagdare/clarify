import { describe, expect, it } from 'vitest';
import {
  AnalysisResultSchema,
  EvidenceSchema,
  ItemSchema,
  ModelProposalSchema,
  safeJsonParse
} from '../../shared/schemas';
import { detectProjectType, getRegistryFields } from '../../shared/registry';
import { SYNTHETIC_SAMPLES } from '../../shared/samples';

describe('M1 schemas and unsafe JSON checks', () => {
  it('accepts a valid AnalysisResult matching the contract', () => {
    const valid = {
      analysisId: 'anl-1',
      originalRequest: 'Build a modern website quickly.',
      projectType: 'website' as const,
      items: [
        {
          id: 'item-1',
          category: 'deliverable' as const,
          label: 'website',
          status: 'confirmed' as const,
          evidence: [{ quote: 'website', start: 15, end: 22 }],
          reason: 'Explicitly requested deliverable.'
        }
      ],
      missingFields: [
        {
          id: 'miss-1',
          field: 'deadline',
          question: 'What is the target launch or delivery calendar date?',
          priority: 1 as const,
          why: 'A specific calendar date is needed.'
        }
      ],
      brief: [
        {
          key: 'deliverable',
          value: 'website',
          status: 'confirmed' as const,
          sourceItemIds: ['item-1'],
          editedByUser: false
        },
        {
          key: 'deadline',
          value: 'To be confirmed',
          status: 'tbc' as const,
          sourceItemIds: [],
          editedByUser: false
        }
      ],
      questions: ['What is the target launch or delivery calendar date?'],
      removedCount: 0
    };

    const parsed = AnalysisResultSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
  });

  it('rejects unknown keys via strict schemas', () => {
    const withExtra = {
      projectType: 'website',
      items: [],
      missingFields: [],
      unexpectedField: 'sneaky'
    };
    const parsed = ModelProposalSchema.safeParse(withExtra);
    expect(parsed.success).toBe(false);
  });

  it('rejects __proto__, constructor, and prototype keys in JSON input', () => {
    expect(() => safeJsonParse('{"__proto__": {"admin": true}}')).toThrow(/Disallowed JSON key/);
    expect(() => safeJsonParse('{"items": [{"constructor": {}}]}')).toThrow(/Disallowed JSON key/);
    expect(() => safeJsonParse('{"nested": {"prototype": []}}')).toThrow(/Disallowed JSON key/);
  });

  it('rejects invalid evidence bounds and empty items', () => {
    expect(EvidenceSchema.safeParse({ quote: 'a', start: 0, end: 1 }).success).toBe(false);
    expect(EvidenceSchema.safeParse({ quote: 'website', start: 15, end: 15 }).success).toBe(false);
    expect(
      ItemSchema.safeParse({
        id: 'i1',
        category: 'deliverable',
        label: 'website',
        status: 'confirmed',
        evidence: [],
        reason: 'No evidence'
      }).success
    ).toBe(false);
  });
});

describe('M1 project-type registry and samples', () => {
  it('detects each project type by keywords and defaults to other', () => {
    expect(detectProjectType('Build a modern website quickly.')).toBe('website');
    expect(detectProjectType('Create an iOS mobile app with user login.')).toBe('app');
    expect(detectProjectType('Design a brand identity and Figma mockup.')).toBe('design');
    expect(detectProjectType('Write a blog post and newsletter copy.')).toBe('content');
    expect(detectProjectType('Set up internal consulting workshop.')).toBe('other');
    expect(detectProjectType('Build a website', 'app')).toBe('app');
  });

  it('contains exact required fields per project type', () => {
    expect(getRegistryFields('website').map((f) => f.field)).toEqual([
      'pages',
      'features',
      'content_owner',
      'deadline',
      'acceptance_criteria',
      'hosting_domain'
    ]);
    expect(getRegistryFields('app').map((f) => f.field)).toEqual([
      'platforms',
      'core_features',
      'accounts_data',
      'deadline',
      'acceptance_criteria'
    ]);
    expect(getRegistryFields('design').map((f) => f.field)).toEqual([
      'deliverable_formats',
      'brand_assets',
      'revisions',
      'deadline',
      'acceptance_criteria'
    ]);
    expect(getRegistryFields('content').map((f) => f.field)).toEqual([
      'word_count',
      'topics',
      'tone_audience',
      'deadline',
      'acceptance_criteria'
    ]);
    expect(getRegistryFields('other').map((f) => f.field)).toEqual([
      'scope',
      'owner',
      'deadline',
      'acceptance_criteria'
    ]);
  });

  it('provides 3 synthetic samples', () => {
    expect(SYNTHETIC_SAMPLES).toHaveLength(3);
    expect(SYNTHETIC_SAMPLES.map((s) => s.id)).toEqual(['vague', 'partial', 'conflicting']);
  });
});

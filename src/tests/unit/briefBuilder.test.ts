import { describe, expect, it } from 'vitest';
import { TBC_VALUE, buildBrief } from '../../shared/index';
import type { Item } from '../../shared/index';

describe('M3 brief builder', () => {
  it('never promotes Unclear items into brief values', () => {
    const items: Item[] = [
      {
        id: 'i-1',
        category: 'deliverable',
        label: 'website',
        status: 'confirmed',
        evidence: [{ quote: 'website', start: 8, end: 15 }],
        reason: 'Confirmed deliverable.'
      },
      {
        id: 'i-2',
        category: 'date',
        label: 'Deliver Friday',
        status: 'unclear',
        conflict: true,
        evidence: [
          { quote: 'Deliver Friday', start: 17, end: 31 },
          { quote: 'launch Monday', start: 40, end: 53 }
        ],
        reason: 'Conflicting dates.'
      },
      {
        id: 'i-3',
        category: 'quality',
        label: 'modern',
        status: 'unclear',
        evidence: [{ quote: 'modern', start: 0, end: 6 }],
        reason: 'Subjective quality.'
      }
    ];

    const brief = buildBrief('website', items);
    expect(brief.find((b) => b.key === 'deliverable')).toEqual({
      key: 'deliverable',
      value: 'website',
      status: 'confirmed',
      sourceItemIds: ['i-1'],
      editedByUser: false
    });
    expect(brief.find((b) => b.key === 'deadline')).toEqual({
      key: 'deadline',
      value: TBC_VALUE,
      status: 'tbc',
      sourceItemIds: [],
      editedByUser: false
    });
    expect(brief.find((b) => b.key === 'acceptance_criteria')).toEqual({
      key: 'acceptance_criteria',
      value: TBC_VALUE,
      status: 'tbc',
      sourceItemIds: [],
      editedByUser: false
    });
  });
});

import { getRegistryFields } from './registry.js';
import { TBC_VALUE } from './schemas.js';
import type { BriefField, Item, ProjectType } from './types.js';

function uniqueQuotes(items: readonly Item[]): string {
  const seen = new Set<string>();
  const quotes: string[] = [];
  for (const item of items) {
    const primary = item.evidence[0]?.quote;
    if (primary && !seen.has(primary)) {
      seen.add(primary);
      quotes.push(primary);
    }
  }
  return quotes.join('; ');
}

function makeConfirmedField(key: string, items: readonly Item[]): BriefField {
  const value = uniqueQuotes(items);
  if (!value) {
    return makeTbcField(key);
  }
  return {
    key,
    value,
    status: 'confirmed',
    sourceItemIds: items.map((item) => item.id),
    editedByUser: false
  };
}

function makeTbcField(key: string): BriefField {
  return {
    key,
    value: TBC_VALUE,
    status: 'tbc',
    sourceItemIds: [],
    editedByUser: false
  };
}

function isCountQuote(quote: string): boolean {
  const lower = quote.toLowerCase();
  return (
    /\b\d+\s*-?\s*(?:page|pages|screen|screens|view|views|word|words|revision|revisions|round|rounds)\b/.test(
      lower
    )
  );
}

function matchConfirmedItemsForField(field: string, confirmed: readonly Item[]): Item[] {
  const quoteContainsAny = (item: Item, words: readonly string[]): boolean => {
    const lower = item.evidence.map((e) => e.quote.toLowerCase()).join(' ');
    return words.some((w) => lower.includes(w));
  };

  switch (field) {
    case 'pages':
      return confirmed.filter(
        (i) => i.category === 'deliverable' && quoteContainsAny(i, ['page', 'pages', 'section', 'sections'])
      );
    case 'features':
    case 'core_features':
      return confirmed.filter((i) => i.category === 'feature');
    case 'content_owner':
    case 'owner':
      return confirmed.filter((i) => i.category === 'responsibility');
    case 'deadline':
      return confirmed.filter((i) => i.category === 'date');
    case 'acceptance_criteria':
      return confirmed.filter((i) => i.category === 'quality');
    case 'hosting_domain':
      return confirmed.filter((i) =>
        quoteContainsAny(i, ['hosting', 'hosted', 'domain', 'vercel', 'netlify', 'aws'])
      );
    case 'platforms':
      return confirmed.filter((i) =>
        quoteContainsAny(i, [
          'ios',
          'android',
          'web app',
          'mobile app',
          'react',
          'next.js',
          'vue',
          'angular',
          'svelte',
          'platform'
        ])
      );
    case 'accounts_data':
      return confirmed.filter((i) =>
        quoteContainsAny(i, ['account', 'accounts', 'login', 'auth', 'database', 'postgresql', 'supabase'])
      );
    case 'deliverable_formats':
      return confirmed.filter((i) =>
        quoteContainsAny(i, ['figma', 'svg', 'pdf', 'png', 'logo', 'mockup', 'wireframe', 'format'])
      );
    case 'brand_assets':
      return confirmed.filter(
        (i) => i.category === 'responsibility' || quoteContainsAny(i, ['brand', 'logo', 'asset'])
      );
    case 'revisions':
      return confirmed.filter((i) => quoteContainsAny(i, ['revision', 'round']));
    case 'word_count':
      return confirmed.filter((i) => quoteContainsAny(i, ['word', 'words', 'page', 'pages']));
    case 'topics':
      return confirmed.filter(
        (i) =>
          i.category === 'feature' ||
          quoteContainsAny(i, ['topic', 'article', 'blog post', 'whitepaper', 'newsletter'])
      );
    case 'tone_audience':
      return confirmed.filter((i) => quoteContainsAny(i, ['tone', 'audience', 'voice']));
    case 'scope':
      return confirmed.filter((i) => i.category === 'deliverable' || i.category === 'feature');
    default:
      return [];
  }
}

/**
 * Builds the project brief strictly from validated Confirmed items.
 * Never converts Missing or Unclear items into a brief value.
 */
export function buildBrief(projectType: ProjectType, validatedItems: readonly Item[]): BriefField[] {
  const confirmed = validatedItems.filter((item) => item.status === 'confirmed');
  const fields: BriefField[] = [];

  // Primary deliverable field (prefer deliverable nouns over pure count items if nouns exist)
  const deliverableItems = confirmed.filter((item) => item.category === 'deliverable');
  const nonCountDeliverables = deliverableItems.filter(
    (item) => !isCountQuote(item.evidence[0]?.quote ?? '')
  );
  const chosenDeliverables = nonCountDeliverables.length > 0 ? nonCountDeliverables : deliverableItems;
  fields.push(
    chosenDeliverables.length > 0
      ? makeConfirmedField('deliverable', chosenDeliverables)
      : makeTbcField('deliverable')
  );

  // Project-type registry fields
  for (const spec of getRegistryFields(projectType)) {
    const matched = matchConfirmedItemsForField(spec.field, confirmed);
    fields.push(
      matched.length > 0 ? makeConfirmedField(spec.field, matched) : makeTbcField(spec.field)
    );
  }

  // Confirmed constraints (tech stack, budget, hosting, etc.)
  const constraintItems = confirmed.filter((item) => item.category === 'constraint');
  fields.push(
    constraintItems.length > 0
      ? makeConfirmedField('constraints', constraintItems)
      : makeTbcField('constraints')
  );

  return fields;
}

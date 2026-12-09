import { detectProjectType, getRegistryFields } from './registry.js';
import type { Item, ItemCategory, ItemStatus, MissingField, ProjectType } from './types.js';

export interface SentenceSpan {
  text: string;
  start: number;
  end: number;
}

export interface RulesOutput {
  projectType: ProjectType;
  items: Item[];
  missingFields: MissingField[];
  sentences: SentenceSpan[];
}

interface RawMatch {
  category: ItemCategory;
  label: string;
  status: ItemStatus;
  quote: string;
  start: number;
  end: number;
  reason: string;
  priorityBoost?: number;
}

const VAGUE_TERMS = [
  'modern',
  'simple',
  'clean',
  'nice',
  'nice-looking',
  'professional',
  'user-friendly',
  'user friendly',
  'sleek',
  'minimal',
  'fast',
  'good',
  'great',
  'awesome',
  'amazing',
  'polished',
  'eye-catching',
  'engaging',
  'cutting-edge',
  'top-notch',
  'world-class',
  'intuitive',
  'attractive',
  'pretty',
  'cool',
  'high-quality',
  'high quality',
  'seamless',
  'flexible',
  'best'
] as const;

const RELATIVE_TIME_PHRASES = [
  'as soon as possible',
  'asap',
  'soon',
  'quickly',
  'tomorrow',
  'next week',
  'next month',
  'this week',
  'right away',
  'immediately',
  'urgently',
  'urgent',
  'end of week',
  'eow'
] as const;

const DELIVERABLE_NOUNS = [
  'e-commerce website',
  'e-commerce site',
  'ecommerce website',
  'ecommerce site',
  'online store',
  'marketing site',
  'brochure site',
  'landing page',
  'sales page',
  'web application',
  'web app',
  'web portal',
  'saas app',
  'mobile app',
  'ios app',
  'android app',
  'brand identity',
  'design system',
  'style guide',
  'case study',
  'blog post',
  'website',
  'web site',
  'homepage',
  'portfolio',
  'storefront',
  'dashboard',
  'whitepaper',
  'newsletter',
  'wireframe',
  'prototype',
  'mockup',
  'article',
  'logo'
] as const;

const CONCRETE_FEATURES = [
  'appointment booking',
  'online ordering',
  'contact form',
  'contact us',
  'pricing table',
  'faq accordion',
  'shopping cart',
  'shop page',
  'photo gallery',
  'newsletter signup',
  'booking system',
  'user accounts',
  'authentication',
  'payment integration',
  'api integration',
  'google maps',
  'live chat',
  'dark mode',
  'dark theme',
  'checkout',
  'analytics',
  'testimonials',
  'reservations',
  'multilingual',
  'gallery',
  'login',
  'search',
  'menu',
  'blog',
  'cms',
  'faq',
  'seo'
] as const;

const TECH_PLATFORMS = [
  'Next.js',
  'WordPress',
  'Webflow',
  'Shopify',
  'TypeScript',
  'PostgreSQL',
  'Supabase',
  'React',
  'Vue',
  'Angular',
  'Svelte',
  'Vercel',
  'Netlify',
  'Figma',
  'Stripe',
  'AWS',
  'iOS',
  'Android'
] as const;

/**
 * Splits analysed text into non-empty sentence spans using linear scanning
 * (zero regex backtracking).
 */
export function splitSentences(text: string): SentenceSpan[] {
  const spans: SentenceSpan[] = [];
  let start = 0;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charAt(i);
    const isHardBreak = ch === '\n' || ch === '!' || ch === '?' || ch === ';';
    const nextCh = i + 1 < text.length ? text.charAt(i + 1) : '';
    const isSentenceDot =
      ch === '.' && (nextCh === '' || nextCh === ' ' || nextCh === '\n' || nextCh === '\t');

    if (isHardBreak || isSentenceDot) {
      const end = ch === '\n' ? i : i + 1;
      pushTrimmedSpan(text, start, end, spans);
      start = i + 1;
    }
  }

  if (start < text.length) {
    pushTrimmedSpan(text, start, text.length, spans);
  }

  return spans;
}

function pushTrimmedSpan(
  source: string,
  rawStart: number,
  rawEnd: number,
  out: SentenceSpan[]
): void {
  let s = rawStart;
  let e = rawEnd;
  while (s < e && isWhitespace(source.charAt(s))) {
    s += 1;
  }
  while (e > s && isWhitespace(source.charAt(e - 1))) {
    e -= 1;
  }
  if (e > s) {
    out.push({ text: source.slice(s, e), start: s, end: e });
  }
}

function isWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
}

function isAsciiWordChar(ch: string): boolean {
  return (
    (ch >= 'a' && ch <= 'z') ||
    (ch >= 'A' && ch <= 'Z') ||
    (ch >= '0' && ch <= '9') ||
    ch === '_' ||
    ch === '-'
  );
}

function findWholePhraseMatches(
  text: string,
  phrase: string,
  caseSensitive = false
): Array<{ start: number; end: number; quote: string }> {
  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? phrase : phrase.toLowerCase();
  const matches: Array<{ start: number; end: number; quote: string }> = [];

  let idx = 0;
  while (idx <= haystack.length - needle.length) {
    const found = haystack.indexOf(needle, idx);
    if (found === -1) {
      break;
    }
    const after = found + needle.length;
    const beforeChar = found === 0 ? ' ' : text.charAt(found - 1);
    const afterChar = after >= text.length ? ' ' : text.charAt(after);

    if (!isAsciiWordChar(beforeChar) && !isAsciiWordChar(afterChar)) {
      matches.push({
        start: found,
        end: after,
        quote: text.slice(found, after)
      });
    }
    idx = found + needle.length;
  }

  return matches;
}

function addRegexMatches(
  text: string,
  pattern: RegExp,
  build: (match: RegExpExecArray) => RawMatch | null,
  out: RawMatch[]
): void {
  pattern.lastIndex = 0;
  let match = pattern.exec(text);
  while (match !== null) {
    const item = build(match);
    if (item && item.quote.length >= 2 && item.quote.length <= 200) {
      out.push(item);
    }
    if (match[0].length === 0) {
      pattern.lastIndex += 1;
    }
    match = pattern.exec(text);
  }
}

/**
 * Deterministic, linear-time rules engine running identically in browser and server.
 */
export function runRulesEngine(analysedText: string, projectTypeHint?: ProjectType): RulesOutput {
  const projectType = detectProjectType(analysedText, projectTypeHint);
  const sentences = splitSentences(analysedText);
  const candidates: RawMatch[] = [];

  // 1. Concrete deliverables
  for (const noun of DELIVERABLE_NOUNS) {
    for (const hit of findWholePhraseMatches(analysedText, noun)) {
      candidates.push({
        category: 'deliverable',
        label: hit.quote,
        status: 'confirmed',
        quote: hit.quote,
        start: hit.start,
        end: hit.end,
        reason: 'Explicitly requested deliverable in source text.',
        priorityBoost: 2
      });
    }
  }

  // 2. Concrete page/screen/word counts (strictly bounded quantifiers, linear time)
  addRegexMatches(
    analysedText,
    /\b[1-9]\d{0,3}(?:\s+|-)pages?\b|\b[1-9]\d{0,3}(?:\s+|-)screens?\b|\b[1-9]\d{0,3}(?:\s+|-)views?\b|\b[1-9]\d{0,4}(?:\s+|-)words?\b|\b[1-9]\d{0,2}(?:\s+|-)revisions?\b|\b[1-9]\d{0,2}(?:\s+|-)rounds?\b/gi,
    (m) => ({
      category: 'deliverable',
      label: m[0],
      status: 'confirmed',
      quote: m[0],
      start: m.index,
      end: m.index + m[0].length,
      reason: 'Explicit numeric scope quantity stated in request.',
      priorityBoost: 2
    }),
    candidates
  );

  // 3. Explicit calendar dates (Month Day[, Year], ISO YYYY-MM-DD, numeric MM/DD[/YYYY])
  addRegexMatches(
    analysedText,
    /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+[1-3]?\d(?:st|nd|rd|th)?(?:,\s*\d{4})?\b|\b\d{4}-\d{2}-\d{2}\b|\b[01]?\d\/[0-3]?\d(?:\/\d{2,4})?\b/gi,
    (m) => ({
      category: 'date',
      label: m[0],
      status: 'confirmed',
      quote: m[0],
      start: m.index,
      end: m.index + m[0].length,
      reason: 'Explicit calendar date stated in request.',
      priorityBoost: 2
    }),
    candidates
  );

  // 4. Relative day-of-week dates (always Unclear without calendar date)
  addRegexMatches(
    analysedText,
    /\b(?:(?:deliver|launch|due|ship|finish|ready|review|by|on)\s+)?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/gi,
    (m) => ({
      category: 'date',
      label: m[0],
      status: 'unclear',
      quote: m[0],
      start: m.index,
      end: m.index + m[0].length,
      reason: 'Weekday given without a specific calendar date.',
      priorityBoost: 1
    }),
    candidates
  );

  // 5. Relative timing phrases (always Unclear)
  for (const phrase of RELATIVE_TIME_PHRASES) {
    for (const hit of findWholePhraseMatches(analysedText, phrase)) {
      candidates.push({
        category: 'date',
        label: hit.quote,
        status: 'unclear',
        quote: hit.quote,
        start: hit.start,
        end: hit.end,
        reason: 'Relative timing phrase needs a concrete calendar date.',
        priorityBoost: 1
      });
    }
  }

  // 6. Vague / subjective quality terms (always Unclear)
  for (const term of VAGUE_TERMS) {
    for (const hit of findWholePhraseMatches(analysedText, term)) {
      candidates.push({
        category: 'quality',
        label: hit.quote,
        status: 'unclear',
        quote: hit.quote,
        start: hit.start,
        end: hit.end,
        reason: 'Subjective term; needs concrete design or acceptance criteria.',
        priorityBoost: 1
      });
    }
  }

  // 7. Responsibilities / owners (bounded single-pass pattern)
  addRegexMatches(
    analysedText,
    /\b(?:I'll|I\s+will|we'll|we\s+will|client\s+will|[A-Z][a-z]{1,20}\s+will)\s+(?:provide|supply|send|share|write|handle|manage|host|review)[^.!?\n;]{0,60}/g,
    (m) => {
      const cleanedQuote = m[0].trimEnd();
      return {
        category: 'responsibility',
        label: cleanedQuote.slice(0, 80),
        status: 'confirmed',
        quote: cleanedQuote,
        start: m.index,
        end: m.index + cleanedQuote.length,
        reason: 'Explicit responsibility statement found in request.',
        priorityBoost: 2
      };
    },
    candidates
  );

  // 8. Tech platforms / constraints
  for (const tech of TECH_PLATFORMS) {
    for (const hit of findWholePhraseMatches(analysedText, tech)) {
      candidates.push({
        category: 'constraint',
        label: hit.quote,
        status: 'confirmed',
        quote: hit.quote,
        start: hit.start,
        end: hit.end,
        reason: 'Explicit platform or technology named in request.',
        priorityBoost: 1
      });
    }
  }

  // 9. Explicit hosting / domain constraints
  addRegexMatches(
    analysedText,
    /\b(?:hosting\s+on|hosted\s+on)\s+[A-Za-z0-9.-]{2,40}\b|\bexisting\s+domain(?:\s+[A-Za-z0-9.-]{2,40})?\b/gi,
    (m) => ({
      category: 'constraint',
      label: m[0],
      status: 'confirmed',
      quote: m[0],
      start: m.index,
      end: m.index + m[0].length,
      reason: 'Explicit hosting or domain detail stated in request.',
      priorityBoost: 2
    }),
    candidates
  );

  // 10. Explicit monetary budget figures
  addRegexMatches(
    analysedText,
    /(?:\$|£|€)\s?\d{1,7}(?:,\d{3})*(?:\.\d{2})?\b/g,
    (m) => ({
      category: 'constraint',
      label: m[0],
      status: 'confirmed',
      quote: m[0],
      start: m.index,
      end: m.index + m[0].length,
      reason: 'Explicit budget figure stated in request.',
      priorityBoost: 1
    }),
    candidates
  );

  // 11. Concrete features
  for (const feature of CONCRETE_FEATURES) {
    for (const hit of findWholePhraseMatches(analysedText, feature)) {
      candidates.push({
        category: 'feature',
        label: hit.quote,
        status: 'confirmed',
        quote: hit.quote,
        start: hit.start,
        end: hit.end,
        reason: 'Specific feature or integration named in request.',
        priorityBoost: 1
      });
    }
  }

  // 12. Explicit acceptance criteria clauses
  addRegexMatches(
    analysedText,
    /\b(?:acceptance\s+criteria|sign[- ]off\s+criteria)\s*:\s*[^.!?\n]{3,140}/gi,
    (m) => {
      const colonIdx = m[0].indexOf(':');
      const value = m[0].slice(colonIdx + 1).trim();
      const offsetInMatch = m[0].indexOf(value, colonIdx + 1);
      if (value.length < 2) {
        return null;
      }
      return {
        category: 'quality',
        label: value.slice(0, 80),
        status: 'confirmed',
        quote: value,
        start: m.index + offsetInMatch,
        end: m.index + offsetInMatch + value.length,
        reason: 'Explicit acceptance criteria stated in request.',
        priorityBoost: 3
      };
    },
    candidates
  );

  const deduped = deduplicateOverlappingCandidates(candidates).slice(0, 40);
  const items: Item[] = deduped.map((c, index) => ({
    id: `rule-${index + 1}`,
    category: c.category,
    label: c.label.slice(0, 80),
    status: c.status,
    evidence: [{ quote: c.quote, start: c.start, end: c.end }],
    reason: c.reason.slice(0, 200)
  }));

  const missingFields = computeMissingFields(projectType, items);

  return {
    projectType,
    items,
    missingFields,
    sentences
  };
}

function deduplicateOverlappingCandidates(candidates: RawMatch[]): RawMatch[] {
  const sorted = [...candidates].sort((a, b) => {
    const boostDiff = (b.priorityBoost ?? 0) - (a.priorityBoost ?? 0);
    if (boostDiff !== 0) {
      return boostDiff;
    }
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) {
      return lenDiff;
    }
    return a.start - b.start;
  });

  const accepted: RawMatch[] = [];
  for (const cand of sorted) {
    const hasOverlap = accepted.some((existing) => overlaps(existing, cand));
    if (!hasOverlap) {
      accepted.push(cand);
    }
  }

  return accepted.sort((a, b) => a.start - b.start);
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * Determines which fields in the project-type registry lack a validated Confirmed item.
 */
export function computeMissingFields(projectType: ProjectType, items: readonly Item[]): MissingField[] {
  const confirmed = items.filter((item) => item.status === 'confirmed');
  const specs = getRegistryFields(projectType);
  const missing: MissingField[] = [];

  for (let i = 0; i < specs.length; i += 1) {
    const spec = specs[i];
    if (!spec) {
      continue;
    }
    if (!isFieldSatisfied(projectType, spec.field, confirmed)) {
      missing.push({
        id: `missing-${spec.field}`,
        field: spec.field,
        question: spec.question,
        priority: spec.priority,
        why: spec.why
      });
    }
  }

  return missing;
}

export function isFieldSatisfied(
  _projectType: ProjectType,
  field: string,
  confirmedItems: readonly Item[]
): boolean {
  const hasQuoteMatching = (words: readonly string[], category?: ItemCategory): boolean =>
    confirmedItems.some((item) => {
      if (category && item.category !== category) {
        return false;
      }
      const lower = item.evidence.map((e) => e.quote.toLowerCase()).join(' ');
      return words.some((w) => lower.includes(w));
    });

  switch (field) {
    case 'pages':
      return hasQuoteMatching(['page', 'pages', 'section', 'sections'], 'deliverable');
    case 'features':
    case 'core_features':
      return confirmedItems.some((i) => i.category === 'feature');
    case 'content_owner':
    case 'owner':
      return confirmedItems.some((i) => i.category === 'responsibility');
    case 'deadline':
      return confirmedItems.some((i) => i.category === 'date');
    case 'acceptance_criteria':
      return confirmedItems.some(
        (i) =>
          i.category === 'quality' &&
          !VAGUE_TERMS.includes(i.label.toLowerCase() as (typeof VAGUE_TERMS)[number])
      );
    case 'hosting_domain':
      return hasQuoteMatching(['hosting', 'hosted', 'domain', 'vercel', 'netlify', 'aws']);
    case 'platforms':
      return hasQuoteMatching([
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
      ]);
    case 'accounts_data':
      return hasQuoteMatching(['account', 'accounts', 'login', 'auth', 'database', 'postgresql', 'supabase']);
    case 'deliverable_formats':
      return hasQuoteMatching(['figma', 'svg', 'pdf', 'png', 'logo', 'mockup', 'wireframe', 'format']);
    case 'brand_assets':
      return (
        confirmedItems.some((i) => i.category === 'responsibility') ||
        hasQuoteMatching(['brand', 'logo', 'asset'])
      );
    case 'revisions':
      return hasQuoteMatching(['revision', 'round']);
    case 'word_count':
      return hasQuoteMatching(['word', 'words', 'page', 'pages']);
    case 'topics':
      return (
        confirmedItems.some((i) => i.category === 'feature') ||
        hasQuoteMatching(['topic', 'article', 'blog post', 'whitepaper', 'newsletter'])
      );
    case 'tone_audience':
      return hasQuoteMatching(['tone', 'audience', 'voice']);
    case 'scope':
      return confirmedItems.some((i) => i.category === 'deliverable' || i.category === 'feature');
    default:
      return false;
  }
}

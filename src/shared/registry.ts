import type { ItemCategory, ProjectType } from './types.js';

export interface RegistryFieldSpec {
  field: string;
  label: string;
  priority: 1 | 2 | 3;
  question: string;
  why: string;
  categories: readonly ItemCategory[];
}

export const PROJECT_TYPE_REGISTRY: Record<ProjectType, readonly RegistryFieldSpec[]> = {
  website: [
    {
      field: 'pages',
      label: 'Pages & scope',
      priority: 1,
      question: 'Which pages or sections should be included in the website?',
      why: 'Page count and structure directly determine build effort and timeline.',
      categories: ['deliverable', 'constraint']
    },
    {
      field: 'features',
      label: 'Features',
      priority: 2,
      question: 'Which interactive features or integrations are required on the site?',
      why: 'Features such as forms, CMS, or e-commerce change scope and technical design.',
      categories: ['feature']
    },
    {
      field: 'content_owner',
      label: 'Content owner',
      priority: 1,
      question: 'Who is responsible for providing copy, images, and brand assets?',
      why: 'Waiting on client-supplied content is a common source of schedule delays.',
      categories: ['responsibility']
    },
    {
      field: 'deadline',
      label: 'Deadline',
      priority: 1,
      question: 'What is the target launch or delivery calendar date?',
      why: 'A specific calendar date is needed to plan milestones and confirm availability.',
      categories: ['date']
    },
    {
      field: 'acceptance_criteria',
      label: 'Acceptance criteria',
      priority: 1,
      question: 'How will we verify the website is complete and ready for sign-off?',
      why: 'Clear sign-off criteria prevent endless revision cycles at handoff.',
      categories: ['quality', 'constraint']
    },
    {
      field: 'hosting_domain',
      label: 'Hosting & domain',
      priority: 3,
      question: 'Where will the website be hosted and who manages the domain setup?',
      why: 'Deployment access and DNS ownership affect launch readiness.',
      categories: ['constraint', 'responsibility']
    }
  ],
  app: [
    {
      field: 'platforms',
      label: 'Platforms',
      priority: 1,
      question: 'Which platforms or devices must the application support at launch?',
      why: 'Targeting web, iOS, or Android drives the architecture and build scope.',
      categories: ['deliverable', 'constraint']
    },
    {
      field: 'core_features',
      label: 'Core features',
      priority: 2,
      question: 'What are the core user workflows and features needed in the first release?',
      why: 'Explicit core workflows separate essential MVP scope from later ideas.',
      categories: ['feature']
    },
    {
      field: 'accounts_data',
      label: 'Accounts & data',
      priority: 2,
      question: 'Does the app require user accounts, authentication, or stored data?',
      why: 'Authentication and data persistence add security and backend requirements.',
      categories: ['feature', 'constraint']
    },
    {
      field: 'deadline',
      label: 'Deadline',
      priority: 1,
      question: 'What is the target calendar date for delivery or launch?',
      why: 'A specific calendar date is required to scope releases realistically.',
      categories: ['date']
    },
    {
      field: 'acceptance_criteria',
      label: 'Acceptance criteria',
      priority: 1,
      question: 'What criteria or test cases will confirm the app is ready for sign-off?',
      why: 'Defined acceptance checks prevent ambiguity during final QA.',
      categories: ['quality', 'constraint']
    }
  ],
  design: [
    {
      field: 'deliverable_formats',
      label: 'Deliverable formats',
      priority: 1,
      question: 'Which final file formats and deliverables do you expect to receive?',
      why: 'Export formats and source files affect production and licensing scope.',
      categories: ['deliverable', 'constraint']
    },
    {
      field: 'brand_assets',
      label: 'Brand assets',
      priority: 2,
      question: 'Which existing brand guidelines, logos, or reference assets will you supply?',
      why: 'Existing brand assets determine whether foundational identity work is needed.',
      categories: ['responsibility', 'feature']
    },
    {
      field: 'revisions',
      label: 'Revisions',
      priority: 3,
      question: 'How many revision rounds should be included in the project scope?',
      why: 'Setting revision expectations keeps the schedule and budget predictable.',
      categories: ['constraint', 'quality']
    },
    {
      field: 'deadline',
      label: 'Deadline',
      priority: 1,
      question: 'What is the specific calendar date for final design delivery?',
      why: 'A confirmed date aligns feedback windows and final production.',
      categories: ['date']
    },
    {
      field: 'acceptance_criteria',
      label: 'Acceptance criteria',
      priority: 1,
      question: 'How will final design approval and sign-off be confirmed?',
      why: 'Clear approval criteria clarify when deliverables are considered complete.',
      categories: ['quality', 'constraint']
    }
  ],
  content: [
    {
      field: 'word_count',
      label: 'Word count & length',
      priority: 1,
      question: 'What target length or word count is needed for each piece of content?',
      why: 'Length determines research depth, drafting time, and pricing.',
      categories: ['deliverable', 'constraint']
    },
    {
      field: 'topics',
      label: 'Topics',
      priority: 2,
      question: 'Which specific topics, angles, or key points should the content cover?',
      why: 'Defined topics keep drafts aligned with your goals and reduce rewrites.',
      categories: ['feature', 'deliverable']
    },
    {
      field: 'tone_audience',
      label: 'Tone & audience',
      priority: 2,
      question: 'Who is the target audience and what tone of voice should be used?',
      why: 'Audience and tone guide structure, vocabulary, and technical depth.',
      categories: ['quality', 'constraint']
    },
    {
      field: 'deadline',
      label: 'Deadline',
      priority: 1,
      question: 'What is the target calendar date for draft review and final delivery?',
      why: 'A firm date lets you schedule interviews, reviews, and editing.',
      categories: ['date']
    },
    {
      field: 'acceptance_criteria',
      label: 'Acceptance criteria',
      priority: 1,
      question: 'What review or approval criteria will confirm the content is final?',
      why: 'Agreed review standards prevent open-ended edits after submission.',
      categories: ['quality', 'constraint']
    }
  ],
  other: [
    {
      field: 'scope',
      label: 'Scope & deliverable',
      priority: 1,
      question: 'What specific deliverables or outcomes are included in this project?',
      why: 'A concrete deliverable list prevents misunderstandings about what is included.',
      categories: ['deliverable', 'feature']
    },
    {
      field: 'owner',
      label: 'Responsibilities',
      priority: 1,
      question: 'Who is responsible for providing required inputs, feedback, and approvals?',
      why: 'Clear ownership avoids bottlenecks once work begins.',
      categories: ['responsibility']
    },
    {
      field: 'deadline',
      label: 'Deadline',
      priority: 1,
      question: 'What is the target calendar date for delivery?',
      why: 'A specific calendar date establishes realistic scheduling.',
      categories: ['date']
    },
    {
      field: 'acceptance_criteria',
      label: 'Acceptance criteria',
      priority: 1,
      question: 'How will we confirm that the work meets your requirements for sign-off?',
      why: 'Defined completion criteria make handoff objective and smooth.',
      categories: ['quality', 'constraint']
    }
  ]
};

const TYPE_KEYWORDS: readonly { type: ProjectType; keywords: readonly string[] }[] = [
  {
    type: 'website',
    keywords: ['website', 'web site', 'landing page', 'homepage', 'portfolio', 'wordpress', 'webflow', 'shopify', 'site']
  },
  {
    type: 'app',
    keywords: ['mobile app', 'web app', 'ios', 'android', 'saas', 'dashboard', 'application', 'app']
  },
  {
    type: 'design',
    keywords: ['logo', 'branding', 'brand identity', 'figma', 'mockup', 'wireframe', 'ui design', 'ux design', 'illustration', 'design']
  },
  {
    type: 'content',
    keywords: ['article', 'blog post', 'copywriting', 'newsletter', 'whitepaper', 'script', 'case study', 'seo copy', 'content']
  }
];

/**
 * Simple case-insensitive whole-word/phrase detection across project types.
 * Defaults to "other" when no keyword matches.
 */
export function detectProjectType(text: string, hint?: ProjectType): ProjectType {
  if (hint) {
    return hint;
  }
  const lower = text.toLowerCase();
  for (const group of TYPE_KEYWORDS) {
    for (const kw of group.keywords) {
      if (containsPhrase(lower, kw)) {
        return group.type;
      }
    }
  }
  return 'other';
}

function containsPhrase(haystack: string, phrase: string): boolean {
  let fromIndex = 0;
  while (fromIndex < haystack.length) {
    const idx = haystack.indexOf(phrase, fromIndex);
    if (idx === -1) {
      return false;
    }
    const before = idx === 0 ? ' ' : haystack.charAt(idx - 1);
    const afterIdx = idx + phrase.length;
    const after = afterIdx >= haystack.length ? ' ' : haystack.charAt(afterIdx);
    if (!isWordChar(before) && !isWordChar(after)) {
      return true;
    }
    fromIndex = idx + 1;
  }
  return false;
}

function isWordChar(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch === '_';
}

export function getRegistryFields(projectType: ProjectType): readonly RegistryFieldSpec[] {
  return PROJECT_TYPE_REGISTRY[projectType];
}

export function getFieldLabel(projectType: ProjectType, fieldKey: string): string {
  if (fieldKey === 'deliverable') {
    return 'Deliverable';
  }
  if (fieldKey === 'constraints') {
    return 'Constraints';
  }
  const match = PROJECT_TYPE_REGISTRY[projectType].find((spec) => spec.field === fieldKey);
  return match ? match.label : fieldKey;
}

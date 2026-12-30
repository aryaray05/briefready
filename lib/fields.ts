import type { FieldKey, QuestionPriority } from './types';

export interface FieldDef {
  key: FieldKey;
  label: string;
  hint: string;
  weight: number;
  impact: string;
}

export const FIELD_DEFS: FieldDef[] = [
  {
    key: 'deliverable',
    label: 'Deliverable',
    hint: 'What is being built',
    weight: 98,
    impact: 'Defines the project',
  },
  {
    key: 'pages',
    label: 'Pages & scope',
    hint: 'Pages, screens or items included',
    weight: 96,
    impact: 'Blocks scoping & quote',
  },
  {
    key: 'features',
    label: 'Features',
    hint: 'Must-have functionality',
    weight: 90,
    impact: 'Affects price & effort',
  },
  {
    key: 'content',
    label: 'Content & assets',
    hint: 'Copy, photos, logo and who supplies them',
    weight: 72,
    impact: 'Affects timeline',
  },
  {
    key: 'style',
    label: 'Design direction',
    hint: 'Look, feel and references',
    weight: 54,
    impact: 'Shapes design',
  },
  {
    key: 'deadline',
    label: 'Deadline',
    hint: 'Calendar date for launch or delivery',
    weight: 93,
    impact: 'Affects timeline',
  },
  {
    key: 'budget',
    label: 'Budget',
    hint: 'Budget or price range',
    weight: 84,
    impact: 'Affects price & viability',
  },
  {
    key: 'signoff',
    label: 'Definition of done',
    hint: 'What must work for sign-off',
    weight: 78,
    impact: 'Protects against scope creep',
  },
  {
    key: 'audience',
    label: 'Audience & goal',
    hint: 'Who it is for and what success means',
    weight: 66,
    impact: 'Shapes scope & tone',
  },
];

export const FIELD_BY_KEY: Record<FieldKey, FieldDef> = Object.fromEntries(
  FIELD_DEFS.map((f) => [f.key, f])
) as Record<FieldKey, FieldDef>;

export function priorityForScore(score: number): QuestionPriority {
  if (score >= 90) return 'high';
  if (score >= 75) return 'medium';
  return 'low';
}

export const DEFAULT_QUESTIONS: Record<FieldKey, string> = {
  deliverable:
    'What exactly do you need built — a website, an app, a logo, or something else?',
  pages: 'How many pages or screens do you need, and what should each one cover?',
  features:
    'Which features are must-haves for launch (for example: contact form, online ordering, payments, booking)?',
  content:
    'Who will write the copy and supply photos, logos and brand assets — and by when?',
  style:
    'What look and feel do you want? Can you share 2–3 reference sites or brands you like?',
  deadline: 'What exact calendar date do you need the project delivered or live by?',
  budget: 'What budget range have you set aside for this project?',
  signoff:
    'What must work before you consider the project complete and ready to sign off?',
  audience:
    'Who is the primary audience, and what should the project help them do?',
};

export const EXAMPLE_PROMPTS: { id: string; label: string; text: string }[] = [
  {
    id: 'bakery',
    label: 'Bakery website',
    text: "Hi! We need a modern website for our bakery. It should feel simple and premium, with online ordering maybe. We need it live ASAP — we'll send the photos and logo.",
  },
  {
    id: 'payments',
    label: 'Hedged payments',
    text: 'We might need online payments. Launch ASAP. Also, maybe a blog and a contact form.',
  },
  {
    id: 'store',
    label: 'Clear online store',
    text: 'We need a 6-page online store for our coffee brand by 15 March 2027 with a budget of $4,500. It needs product pages, a cart and checkout, and online payments. We will send product photos and our logo. Sign-off when orders can be placed and paid for.',
  },
  {
    id: 'app',
    label: 'Fitness app MVP',
    text: "We're thinking about a mobile app for our gym members. Maybe class booking and push notifications, but not sure yet. We'd like it launched soon and we don't have a budget range yet. We can share our logo and photos.",
  },
];

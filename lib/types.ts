export const FIELD_KEYS = [
  'deliverable',
  'pages',
  'features',
  'content',
  'style',
  'deadline',
  'budget',
  'signoff',
  'audience',
] as const;

export type FieldKey = (typeof FIELD_KEYS)[number];

export type EvidenceState = 'confirmed' | 'unclear';
export type FieldState = EvidenceState | 'missing';
export type EngineMode = 'gemini+rules' | 'rules-only';
export type QuestionPriority = 'high' | 'medium' | 'low';
export type FlagKind = 'confirmed' | 'unclear' | 'hedge' | 'vague' | 'date';

export interface Evidence {
  id: string;
  field: FieldKey;
  /** Code-decided state — never taken on trust from the model. */
  state: EvidenceState;
  /** Verbatim span from the original request. */
  quote: string;
  /** Full_defensible sentence around the quote. */
  sentence: string;
  /** Offsets of `quote` inside the original request. */
  start: number;
  end: number;
  /** Short explanation of why the code decided this state. */
  reason: string;
  /** Trigger words found (hedge / negation / vague term). */
  flags: string[];
  /** Which layer proposed the quote. */
  source: 'ai' | 'rules' | 'client';
  /** Clean, server-derived label for this piece of evidence (never model-written prose). */
  value: string;
  /** Named document that supplied this quote, when a multi-source review is active. */
  sourceName?: string;
  sourceId?: string;
  /** Page, paragraph or WhatsApp message date within the named document. */
  location?: string;
}

export interface BriefField {
  key: FieldKey;
  label: string;
  hint: string;
  weight: number;
  impact: string;
  state: FieldState;
  /** Code-derived initial value. Unresolved fields read "To be confirmed". */
  value: string;
  why: string;
  evidence: Evidence[];
  question: string;
  defaultQuestion: string;
  questionScore: number;
  questionPriority: QuestionPriority;
  questionRank: number;
}

export interface FlaggedTerm {
  term: string;
  kind: FlagKind;
  start: number;
  end: number;
  note: string;
}

export interface AnalysisStats {
  modelItems: number;
  verifiedQuotes: number;
  droppedQuotes: number;
  ruleEvidence: number;
  tookMs: number;
}

export interface AnalysisResult {
  version: 1;
  originalText: string;
  fields: BriefField[];
  flaggedTerms: FlaggedTerm[];
  counts: {
    confirmed: number;
    unclear: number;
    missing: number;
  };
  engine: EngineMode;
  model: string | null;
  fallbackReason: string | null;
  stats: AnalysisStats;
}

export interface ChecklistItem {
  id: string;
  text: string;
  checked: boolean;
  fieldKey: FieldKey | null;
  custom?: boolean;
  /** True once the user has typed over the auto-generated text. */
  edited?: boolean;
}

export interface QuestionItem {
  id: string;
  fieldKey: FieldKey | null;
  text: string;
  originalText: string;
  edited: boolean;
  custom?: boolean;
  score: number;
  impact: string;
  priority: QuestionPriority;
  fieldLabel: string;
}

export interface ChangeLogEntry {
  id: string;
  actor: 'client' | 'me';
  fieldKey: FieldKey | null;
  fieldLabel: string;
  from: string;
  to: string;
  at: string;
}

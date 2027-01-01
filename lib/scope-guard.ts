import { budgetKeysFromText, calendarDateKeys } from './analyzer';
import type { AnalysisResult, Evidence, FieldKey, FieldState } from './types';
import type { EditableField } from './workspace';
import { humaniseQuote, TO_BE_CONFIRMED } from './values';

export type ScopeChangeCategory = 'New' | 'Changed' | 'Contradicts';

export interface ScopeVersionField {
  key: FieldKey;
  label: string;
  state: FieldState;
  value: string;
}

export interface ScopeVersionChange {
  category: ScopeChangeCategory;
  fieldKey: FieldKey;
  fieldLabel: string;
  quote: string;
  before: string;
  after: string;
}

export interface ScopeVersionSnapshot {
  version: number;
  createdAt: string;
  fields: ScopeVersionField[];
  changeLog: ScopeVersionChange[];
}

export interface ScopeFollowupItem {
  category: ScopeChangeCategory;
  fieldKey: FieldKey;
  fieldLabel: string;
  quote: string;
  value: string;
  state: FieldState;
  reason: string;
  evidence?: Evidence;
}

export interface ScopeFollowupReport {
  text: string;
  items: ScopeFollowupItem[];
  needsReview: string[];
  noChangesDetected: boolean;
  impact: { budget: boolean; deadline: boolean; features: boolean };
  changeRequestDraft: string;
}

interface SentenceRange {
  text: string;
  start: number;
  end: number;
}

function sentenceRanges(text: string): SentenceRange[] {
  const output: SentenceRange[] = [];
  const matcher = /[^.!?;\r\n]+(?:[.!?;]+(?=\s|$)|(?=\r?$)|$)|[^\S\r\n]+/gm;
  for (const match of text.matchAll(matcher)) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const leading = raw.indexOf(trimmed);
    const start = (match.index ?? 0) + leading;
    output.push({ text: trimmed, start, end: start + trimmed.length });
  }
  return output;
}

function independentClauses(sentence: SentenceRange): SentenceRange[] {
  const clauses: SentenceRange[] = [];
  const separators = /(?:\s+\b(?:and|but|however)\b\s+|,\s+)(?=(?:we|i|our|my|the|client|founder|it|they|he|she|add|include|remove|drop|exclude|change|increase|reduce|launch|deliver|finish|go\s+live)\b)/gi;
  let from = 0;
  for (const match of sentence.text.matchAll(separators)) {
    const boundary = match.index ?? sentence.text.length;
    const text = sentence.text.slice(from, boundary).trim();
    const startOffset = sentence.text.slice(from, boundary).indexOf(text);
    if (text) clauses.push({ text, start: sentence.start + from + startOffset, end: sentence.start + from + startOffset + text.length });
    from = boundary + match[0].length;
  }
  const tail = sentence.text.slice(from).trim();
  if (tail) {
    const leading = sentence.text.slice(from).indexOf(tail);
    clauses.push({ text: tail, start: sentence.start + from + leading, end: sentence.start + from + leading + tail.length });
  }
  return clauses.length > 0 ? clauses : [sentence];
}

function normalize(value: string): string {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(?:a|an|the)\s+/, '');
}

function pageKeys(value: string): string[] {
  return [...value.matchAll(/\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*-?\s*(?:pages?|screens?)\b/gi)]
    .map((match) => match[1].toLowerCase())
    .map((raw) => ({ one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12' }[raw] ?? raw));
}

function valueKeys(fieldKey: FieldKey, value: string): string[] {
  if (fieldKey === 'budget') return budgetKeysFromText(value);
  if (fieldKey === 'deadline') return calendarDateKeys(value);
  if (fieldKey === 'pages') return pageKeys(value).map((key) => `pages:${key}`);
  if (fieldKey === 'features') return value.split(/\s+\+\s+|\s+·\s+/).map(normalize).filter(Boolean);
  return normalize(value) ? [normalize(value)] : [];
}

function hasMatchingBaseline(fieldKey: FieldKey, incoming: string, baseline: ScopeVersionField): boolean {
  const incomingKeys = valueKeys(fieldKey, incoming);
  const baselineKeys = valueKeys(fieldKey, baseline.value);
  return incomingKeys.length > 0 && incomingKeys.some((key) => baselineKeys.includes(key));
}

function findField(baseline: ScopeVersionField[], key: FieldKey): ScopeVersionField {
  return baseline.find((field) => field.key === key) ?? {
    key,
    label: key,
    state: 'missing',
    value: TO_BE_CONFIRMED,
  };
}

function quoteForEvidence(evidence: Evidence, sentence: SentenceRange): string {
  return evidence.quote.trim() || sentence.text;
}

function shouldReview(sentence: string): boolean {
  return /\b(?:maybe|perhaps|possibly|might|could|some|soon|someday|not sure|sort of|kind of)\b/i.test(sentence);
}

function isEarlierDeadline(sentence: string): boolean {
  return /\b(?:one|1)\s+week\s+(?:earlier|sooner|faster)\b|\b(?:deliver|launch|finish|go live)\s+(?:a\s+bit\s+)?(?:earlier|sooner)\b/i.test(sentence);
}

function hasFeatureNegation(sentence: string, baseline: ScopeVersionField): boolean {
  if (baseline.key !== 'features' || baseline.state === 'missing') return false;
  const baseParts = baseline.value.split(/\s+\+\s+|\s+·\s+/).map(normalize).filter(Boolean);
  const line = normalize(sentence);
  return /\b(?:do not need|don't need|does not need|remove|drop|exclude|no longer need|without)\b/i.test(sentence) &&
    baseParts.some((part) => part.length > 2 && line.includes(part));
}

function addItem(items: ScopeFollowupItem[], item: ScopeFollowupItem): void {
  if (!items.some((existing) => existing.category === item.category && existing.fieldKey === item.fieldKey && existing.quote === item.quote)) {
    items.push(item);
  }
}

function directFeatureInstruction(sentence: SentenceRange): { kind: 'add' | 'remove'; value: string; quote: string; evidence: Evidence } | null {
  const match = sentence.text.match(/\b(?:also\s+)?(add|include|introduce|remove|drop|exclude|take out)\s+(?:a|an|the|some|new)\s+([^.!?,;]+?)(?=\s+(?:too|as well|from launch scope|from the scope|to launch scope)\b|\s+and\s+(?:deliver|launch|finish|go live|keep|reduce|increase|change)\b|[.!?,;]|$)/i);
  if (!match) return null;
  const rawValue = match[2].trim().replace(/\s+(?:feature|functionality)$/i, '').trim();
  if (!rawValue || rawValue.length > 70) return null;
  const kind = /^(?:remove|drop|exclude|take out)$/i.test(match[1]) ? 'remove' : 'add';
  const start = sentence.start + (match.index ?? 0);
  const quote = match[0].trim();
  const value = humaniseQuote('features', rawValue);
  const evidence: Evidence = {
    id: `scope-followup:features:${start}`,
    field: 'features',
    state: kind === 'remove' ? 'unclear' : 'confirmed',
    quote,
    sentence: sentence.text,
    start,
    end: start + quote.length,
    reason: kind === 'remove' ? 'Negated feature in an agreed scope.' : 'Explicit client request to add this feature.',
    flags: kind === 'remove' ? ['negation', 'scope conflict'] : [],
    source: 'client',
    value,
  };
  return { kind, value, quote, evidence };
}

function draftFor(items: ScopeFollowupItem[]): string {
  const details = items.map((item) => `• ${item.category} ${item.fieldLabel}: “${item.quote}”`).join('\n');
  if (!details) return 'Could you confirm the price and delivery date for the agreed scope?';
  return `Could you confirm the price and delivery date for these requested scope changes?\n\n${details}\n\nPlease reply with any price change and the date you can commit to.`;
}

export function makeScopeVersionSnapshot(
  version: number,
  fields: EditableField[],
  changeLog: ScopeVersionChange[] = [],
  createdAt = new Date().toISOString()
): ScopeVersionSnapshot {
  return {
    version,
    createdAt,
    fields: fields.map(({ key, label, state, value }) => ({ key, label, state, value })),
    changeLog,
  };
}

export async function analyzeScopeFollowup(
  text: string,
  baseline: ScopeVersionField[],
  analyzeText: (text: string) => Promise<AnalysisResult>
): Promise<ScopeFollowupReport> {
  const analysis = await analyzeText(text);
  const ranges = sentenceRanges(text);
  const evidence = analysis.fields.flatMap((field) => field.evidence.map((item) => ({ fieldKey: field.key, item })));
  const items: ScopeFollowupItem[] = [];
  const needsReview: string[] = [];
  const classifiedSentences = new Set<number>();

  for (const [index, sentence] of ranges.entries()) {
    const sentenceEvidence = evidence.filter(({ item }) =>
      (item.start < sentence.end && item.end > sentence.start) || sentence.text.includes(item.quote)
    );
    const deadlineBaseline = findField(baseline, 'deadline');
    const earlierDeadline = isEarlierDeadline(sentence.text);
    if (earlierDeadline) {
      addItem(items, {
        category: 'Changed',
        fieldKey: 'deadline',
        fieldLabel: deadlineBaseline.label,
        quote: sentence.text,
        value: TO_BE_CONFIRMED,
        state: 'unclear',
        reason: 'The follow-up moves delivery earlier but does not name an exact date.',
      });
    }

    let directFeatureHandled = false;
    const directFeature = directFeatureInstruction(sentence);
    if (directFeature) {
      const current = findField(baseline, 'features');
      const matching = hasMatchingBaseline('features', directFeature.value, current);
      if (directFeature.kind === 'remove' && matching) {
        addItem(items, {
          category: 'Contradicts',
          fieldKey: 'features',
          fieldLabel: current.label,
          quote: directFeature.quote,
          value: directFeature.value,
          state: 'unclear',
          reason: 'This follow-up conflicts with the agreed feature list.',
          evidence: directFeature.evidence,
        });
        directFeatureHandled = true;
      } else if (directFeature.kind === 'add' && !matching) {
        addItem(items, {
          category: 'New',
          fieldKey: 'features',
          fieldLabel: current.label,
          quote: directFeature.quote,
          value: directFeature.value,
          state: 'confirmed',
          reason: 'Explicit client request to add a feature after version 1.',
          evidence: directFeature.evidence,
        });
        directFeatureHandled = true;
      }
    }

    const seenFields = new Set<FieldKey>();
    for (const match of sentenceEvidence) {
      const { fieldKey, item: evidenceItem } = match;
      if (earlierDeadline && fieldKey === 'deadline') {
        seenFields.add(fieldKey);
        continue;
      }
      if (directFeatureHandled && fieldKey === 'features') {
        seenFields.add(fieldKey);
        continue;
      }
      const current = findField(baseline, fieldKey);
      const matching = hasMatchingBaseline(fieldKey, evidenceItem.value || evidenceItem.quote, current);
      const negatesAgreedFeature = fieldKey === 'features' && hasFeatureNegation(sentence.text, current);
      if (negatesAgreedFeature || (evidenceItem.state === 'unclear' && /^Negated\b/i.test(evidenceItem.reason) && matching)) {
        addItem(items, {
          category: 'Contradicts',
          fieldKey,
          fieldLabel: current.label,
          quote: quoteForEvidence(evidenceItem, sentence),
          value: evidenceItem.value,
          state: 'unclear',
          reason: 'This follow-up conflicts with the agreed scope.',
          evidence: evidenceItem,
        });
        seenFields.add(fieldKey);
        continue;
      }

      if (evidenceItem.state !== 'confirmed') {
        if (!seenFields.has(fieldKey)) needsReview.push(sentence.text);
        seenFields.add(fieldKey);
        continue;
      }

      if (matching) {
        seenFields.add(fieldKey);
        continue;
      }

      const category: ScopeChangeCategory = fieldKey === 'features' || current.state === 'missing' ? 'New' : 'Changed';
      addItem(items, {
        category,
        fieldKey,
        fieldLabel: current.label,
        quote: quoteForEvidence(evidenceItem, sentence),
        value: evidenceItem.value,
        state: evidenceItem.state,
        reason: `${current.state === 'missing' ? 'New information' : 'Different from the agreed version'} in the client follow-up.`,
        evidence: evidenceItem,
      });
      seenFields.add(fieldKey);
    }

    if (shouldReview(sentence.text) && sentenceEvidence.some(({ item }) => item.state !== 'confirmed')) {
      needsReview.push(sentence.text);
    }

    const clauses = independentClauses(sentence);
    let allClausesClassified = true;
    for (const clause of clauses) {
      const hasEvidence = sentenceEvidence.some(({ item }) => item.start < clause.end && item.end > clause.start);
      const hasDirectFeature = Boolean(directFeature && directFeature.evidence.start < clause.end && directFeature.evidence.end > clause.start);
      const hasEarlierDeadline = isEarlierDeadline(clause.text);
      if (!hasEvidence && !hasDirectFeature && !hasEarlierDeadline) {
        needsReview.push(clause.text);
        allClausesClassified = false;
      }
    }
    if (allClausesClassified && (directFeatureHandled || earlierDeadline || seenFields.size > 0 || sentenceEvidence.length > 0)) {
      classifiedSentences.add(index);
    }
  }

  const uniqueReview = [...new Set(needsReview.map((line) => line.trim()).filter(Boolean))];
  const impact = {
    budget: items.some((item) => item.fieldKey === 'budget' || item.fieldKey === 'features') || /\b(?:budget|price|cost)\b|₹|\$|€|£/i.test(text),
    deadline: items.some((item) => item.fieldKey === 'deadline') || /\b(?:deadline|launch|deliver|earlier|sooner|date|soon|next month)\b/i.test(text),
    features: items.some((item) => item.fieldKey === 'features') || /\b(?:add|remove|drop|exclude|feature|blog|form|payment|booking|faq)\b/i.test(text),
  };
  return {
    text,
    items,
    needsReview: uniqueReview,
    noChangesDetected: items.length === 0 && uniqueReview.length === 0 && classifiedSentences.size === ranges.length,
    impact,
    changeRequestDraft: draftFor(items),
  };
}

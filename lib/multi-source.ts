import { budgetKeysFromText, calendarDateKeys } from './analyzer';
import { FIELD_DEFS, priorityForScore } from './fields';
import { TO_BE_CONFIRMED } from './values';
import {
  MAX_SOURCE_DOCUMENTS,
  parseWhatsAppExport,
  paragraphSegments,
  type SourceDocument,
  type SourceSegment,
} from './source-documents';
import type { AnalysisResult, BriefField, Evidence, FieldKey, FlaggedTerm } from './types';

const ANALYSIS_BATCH_LIMIT = 7_900;
const MULTI_VALUE_FIELDS = new Set<FieldKey>(['features', 'deliverable', 'content', 'style', 'signoff', 'audience']);

interface PreparedSource {
  id: string;
  name: string;
  kind: SourceDocument['kind'];
  text: string;
  segments: SourceSegment[];
}

interface AnalysisSegment extends SourceSegment {
  sourceId: string;
  sourceName: string;
  displayStart: number;
}

interface BatchSegment extends AnalysisSegment {
  batchStart: number;
  batchEnd: number;
}

interface AnalysisBatch {
  text: string;
  segments: BatchSegment[];
  index: number;
}

interface EvidenceConflict {
  evidence: Evidence[];
  question: string;
  reason: string;
}

function prepareSource(source: SourceDocument): PreparedSource | null {
  const name = source.name.trim() || 'Untitled source';
  const whatsapp = parseWhatsAppExport(source.text);
  if (whatsapp.isWhatsApp) {
    if (!source.clientName || !whatsapp.senderNames.includes(source.clientName)) {
      throw new Error(`Choose which WhatsApp name is the client in “${name}”.`);
    }
    const clientMessages = whatsapp.messages.filter(
      (message) => !message.isSystem && message.sender === source.clientName && message.text.trim()
    );
    let text = '';
    const segments: SourceSegment[] = [];
    for (const message of clientMessages) {
      if (text) text += '\n\n';
      segments.push({ text: message.text.trim(), location: `Message ${message.date}`, start: text.length });
      text += message.text.trim();
    }
    if (!text.trim()) return null;
    return { id: source.id, name, kind: source.kind, text, segments };
  }

  const segments = source.segments?.length ? source.segments : paragraphSegments(source.text);
  if (!source.text.trim() || segments.length === 0) return null;
  return { id: source.id, name, kind: source.kind, text: source.text, segments };
}

function splitOversizedSegment(segment: AnalysisSegment): AnalysisSegment[] {
  if (segment.text.length <= ANALYSIS_BATCH_LIMIT) return [segment];
  const pieces: AnalysisSegment[] = [];
  let start = 0;
  while (start < segment.text.length) {
    let end = Math.min(start + ANALYSIS_BATCH_LIMIT, segment.text.length);
    if (end < segment.text.length) {
      const preferred = Math.max(
        segment.text.lastIndexOf('. ', end),
        segment.text.lastIndexOf(' ', end)
      );
      if (preferred > start + ANALYSIS_BATCH_LIMIT * 0.55) end = preferred + 1;
    }
    const piece = segment.text.slice(start, end).trim();
    if (piece) {
      const leading = segment.text.slice(start, end).search(/\S/);
      pieces.push({ ...segment, text: piece, start: segment.start + start + Math.max(leading, 0) });
    }
    start = end;
  }
  return pieces;
}

function makeBatches(segments: AnalysisSegment[]): AnalysisBatch[] {
  const batches: AnalysisBatch[] = [];
  let current: AnalysisBatch = { text: '', segments: [], index: 0 };
  const push = () => {
    if (current.text.trim().length >= 10) batches.push(current);
    current = { text: '', segments: [], index: batches.length };
  };

  for (const original of segments) {
    for (const segment of splitOversizedSegment(original)) {
      const separator = current.text ? '\n\n' : '';
      if (current.text.length + separator.length + segment.text.length > ANALYSIS_BATCH_LIMIT) push();
      const nextSeparator = current.text ? '\n\n' : '';
      const batchStart = current.text.length + nextSeparator.length;
      current.text += `${nextSeparator}${segment.text}`;
      current.segments.push({
        ...segment,
        batchStart,
        batchEnd: batchStart + segment.text.length,
      });
    }
  }
  push();
  return batches;
}

function evidenceForValueConflict(field: FieldKey, evidence: Evidence[]): Evidence[] {
  const byValue = new Map<string, Evidence[]>();
  for (const item of evidence) {
    let keys: string[] = [];
    if (field === 'deadline') keys = calendarDateKeys(item.quote);
    if (field === 'budget') keys = budgetKeysFromText(item.quote);
    if (field === 'pages') {
      const pageCount = pageCountKey(item.quote);
      if (pageCount) keys = [pageCount];
    }
    for (const key of keys) byValue.set(key, [...(byValue.get(key) ?? []), item]);
  }

  const uniqueKeys = [...byValue.keys()];
  for (let firstIndex = 0; firstIndex < uniqueKeys.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < uniqueKeys.length; secondIndex += 1) {
      const firstGroup = byValue.get(uniqueKeys[firstIndex]) ?? [];
      const secondGroup = byValue.get(uniqueKeys[secondIndex]) ?? [];
      for (const first of firstGroup) {
        const second = secondGroup.find((item) => item.sourceId !== first.sourceId);
        if (second) return [first, second];
      }
    }
  }
  return [];
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

function pageCountKey(value: string): string | null {
  const match = value.match(/\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*-?\s*(?:pages?|screens?)\b/i);
  if (!match) return null;
  const count = Number(match[1]) || NUMBER_WORDS[match[1].toLowerCase()];
  return count ? `pages:${count}` : null;
}

function featureKey(evidence: Evidence): string {
  return evidence.value
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(?:a|an|the|some)\s+/, '');
}

function featureConflict(evidence: Evidence[]): Evidence[] {
  const byFeature = new Map<string, Evidence[]>();
  for (const item of evidence) {
    const key = featureKey(item);
    if (key) byFeature.set(key, [...(byFeature.get(key) ?? []), item]);
  }
  for (const items of byFeature.values()) {
    for (const wanted of items.filter((item) => item.state === 'confirmed')) {
      const refused = items.find((item) =>
        item.state === 'unclear' &&
        item.sourceId !== wanted.sourceId &&
        /^Negated with/i.test(item.reason)
      );
      if (refused) return [wanted, refused];
    }
  }
  return [];
}

function conflictQuestion(evidence: Evidence[], label: string): string {
  const first = evidence[0];
  const second = evidence.find((item) => item.sourceId !== first.sourceId) ?? evidence[1] ?? first;
  const cite = (item: Evidence) => `“${item.quote}” (${item.sourceName ?? 'Source'} · ${item.location ?? 'text'})`;
  return `Conflicting sources for ${label}: ${cite(first)} and ${cite(second)}. Which version should the brief use?`;
}

function valueList(field: FieldKey, evidence: Evidence[]): string {
  const confirmed = evidence.filter((item) => item.state === 'confirmed');
  const unique = new Map<string, string>();
  for (const item of confirmed) {
    const value = item.value.trim();
    if (value && value !== TO_BE_CONFIRMED) unique.set(value.toLocaleLowerCase(), value);
  }
  const values = [...unique.values()];
  if (values.length === 0) return TO_BE_CONFIRMED;
  if (!MULTI_VALUE_FIELDS.has(field)) return values[0];
  return values.join(field === 'style' ? ' · ' : ' + ');
}

function buildMergedFields(results: AnalysisResult[], evidenceByKey: Map<FieldKey, Evidence[]>): BriefField[] {
  const fields = FIELD_DEFS.map((definition) => {
    const templates = results.flatMap((result) => result.fields.filter((field) => field.key === definition.key));
    const template = templates[0];
    const evidence = (evidenceByKey.get(definition.key) ?? []).slice().sort((a, b) => a.start - b.start);
    const valueConflict = evidenceForValueConflict(definition.key, evidence);
    const featureRefusal = definition.key === 'features' ? featureConflict(evidence) : [];
    const conflictEvidence = valueConflict.length > 0 ? valueConflict : featureRefusal;
    const hasConflict = conflictEvidence.length > 0;
    if (hasConflict) {
      for (const item of conflictEvidence) {
        item.state = 'unclear';
        item.reason = definition.key === 'features'
          ? 'Conflicting sources — one source wants this feature and another refuses it.'
          : `Conflicting sources — the ${definition.label.toLocaleLowerCase()} value differs between documents.`;
        if (!item.flags.includes('conflicting sources')) item.flags.push('conflicting sources');
      }
      for (const item of evidence) {
        if (definition.key !== 'features') {
          item.state = 'unclear';
          item.reason = `Conflicting sources — the ${definition.label.toLocaleLowerCase()} value differs between documents.`;
          if (!item.flags.includes('conflicting sources')) item.flags.push('conflicting sources');
        }
      }
    }

    const confirmed = evidence.filter((item) => item.state === 'confirmed');
    const unclear = evidence.filter((item) => item.state === 'unclear');
    const state: BriefField['state'] = hasConflict ? 'unclear' : confirmed.length > 0 ? 'confirmed' : unclear.length > 0 ? 'unclear' : 'missing';
    const value = state === 'confirmed' ? valueList(definition.key, evidence) : TO_BE_CONFIRMED;
    const question = hasConflict
      ? conflictQuestion(conflictEvidence, definition.label)
      : state === 'missing'
        ? template?.defaultQuestion ?? definition.label
        : state === 'unclear' || (MULTI_VALUE_FIELDS.has(definition.key) && unclear.length > 0)
          ? templates.find((item) => item.question.trim())?.question ?? template?.defaultQuestion ?? ''
          : '';
    const why = hasConflict
      ? 'Conflicting sources — confirm which version is correct.'
      : state === 'missing'
        ? 'Not mentioned in the supplied sources.'
        : state === 'unclear'
          ? unclear[0]?.reason ?? 'The sources need clarification.'
          : `Backed by ${confirmed.length} verbatim quote${confirmed.length === 1 ? '' : 's'} across the supplied sources.` +
            (unclear.length > 0 ? ` ${unclear.length} unclear mention${unclear.length === 1 ? '' : 's'} need confirmation.` : '');
    const questionScore = question
      ? definition.weight + (state === 'missing' ? 4 : state === 'unclear' ? 6 : 2) + (definition.key === 'deadline' ? 2 : 0)
      : 0;

    return {
      ...template,
      ...definition,
      state,
      value,
      why,
      evidence,
      question,
      defaultQuestion: template?.defaultQuestion ?? definition.label,
      questionScore,
      questionPriority: priorityForScore(questionScore),
      questionRank: 0,
    } satisfies BriefField;
  });

  const ranked = fields.filter((field) => field.question).slice().sort((a, b) => b.questionScore - a.questionScore || b.weight - a.weight);
  ranked.forEach((field, index) => { field.questionRank = index + 1; });
  return fields;
}

export function sourceInputSignature(primaryText: string, primaryName: string, primaryClientName: string, sources: SourceDocument[]): string {
  const raw = JSON.stringify([primaryText, primaryName, primaryClientName, sources]);
  let hash = 2_166_136_261;
  for (let index = 0; index < raw.length; index += 1) {
    hash ^= raw.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return `sources-v1-${raw.length}-${(hash >>> 0).toString(16)}`;
}

export async function analyzeSources(
  inputSources: SourceDocument[],
  analyzeText: (text: string) => Promise<AnalysisResult>
): Promise<AnalysisResult> {
  if (inputSources.length > MAX_SOURCE_DOCUMENTS) {
    throw new Error(`Use up to ${MAX_SOURCE_DOCUMENTS} named sources in one review.`);
  }
  const sources = inputSources.map(prepareSource).filter((source): source is PreparedSource => source !== null);
  if (sources.length === 0) throw new Error('Add readable client text in at least one named source.');

  let originalText = '';
  const analysisSegments: AnalysisSegment[] = [];
  for (const source of sources) {
    if (originalText) originalText += '\n\n';
    const singlePrimarySource = sources.length === 1 && source.id === 'primary-source';
    const heading = singlePrimarySource ? '' : `${source.name} (${source.kind.toUpperCase()})\n`;
    const bodyDisplayStart = originalText.length + heading.length;
    originalText += `${heading}${source.text}`;
    source.segments.forEach((segment) => {
      analysisSegments.push({
        ...segment,
        sourceId: source.id,
        sourceName: source.name,
        displayStart: bodyDisplayStart + segment.start,
      });
    });
  }

  const batches = makeBatches(analysisSegments);
  if (batches.length === 0) throw new Error('The selected client messages do not contain enough readable text.');
  const results = await Promise.all(batches.map((batch) => analyzeText(batch.text)));
  const evidenceByKey = new Map<FieldKey, Evidence[]>(FIELD_DEFS.map((field) => [field.key, []]));
  const flaggedTerms: FlaggedTerm[] = [];

  for (const [batchIndex, batch] of batches.entries()) {
    const result = results[batchIndex];
    for (const field of result.fields) {
      for (const item of field.evidence) {
        const segment = batch.segments.find((candidate) => item.start >= candidate.batchStart && item.start < candidate.batchEnd);
        const shift = segment ? segment.displayStart + (item.start - segment.batchStart) - item.start : 0;
        const location = segment?.location ?? 'Source text';
        const globalStart = item.start + shift;
        const globalEnd = item.end + shift;
        evidenceByKey.get(field.key)!.push({
          ...item,
          id: `${item.field}:${globalStart}:${globalEnd}:${segment?.sourceId ?? batch.index}`,
          start: globalStart,
          end: globalEnd,
          sourceId: segment?.sourceId,
          sourceName: segment?.sourceName,
          location,
        });
      }
    }
    for (const term of result.flaggedTerms) {
      const segment = batch.segments.find((candidate) => term.start >= candidate.batchStart && term.start < candidate.batchEnd);
      const shift = segment ? segment.displayStart + (term.start - segment.batchStart) - term.start : 0;
      flaggedTerms.push({ ...term, start: term.start + shift, end: term.end + shift });
    }
  }

  const fields = buildMergedFields(results, evidenceByKey);
  const counts = {
    confirmed: fields.filter((field) => field.state === 'confirmed').length,
    unclear: fields.filter((field) => field.state === 'unclear').length,
    missing: fields.filter((field) => field.state === 'missing').length,
  };
  const engines = results.map((result) => result.engine);
  const fallbackReasons = [...new Set(results.map((result) => result.fallbackReason).filter((reason): reason is string => Boolean(reason)))];

  return {
    version: 1,
    originalText,
    fields,
    flaggedTerms: flaggedTerms.sort((a, b) => a.start - b.start),
    counts,
    engine: engines.includes('gemini+rules') ? 'gemini+rules' : 'rules-only',
    model: results.find((result) => result.model)?.model ?? null,
    fallbackReason: fallbackReasons.length > 0 ? fallbackReasons.join(' ') : null,
    stats: {
      modelItems: results.reduce((sum, result) => sum + result.stats.modelItems, 0),
      verifiedQuotes: results.reduce((sum, result) => sum + result.stats.verifiedQuotes, 0),
      droppedQuotes: results.reduce((sum, result) => sum + result.stats.droppedQuotes, 0),
      ruleEvidence: results.reduce((sum, result) => sum + result.stats.ruleEvidence, 0),
      tookMs: results.reduce((sum, result) => sum + result.stats.tookMs, 0),
    },
  };
}

import type { FieldKey } from './types';

export type VagueKind = 'style' | 'urgency' | 'budget' | 'scope' | 'generic';

export interface TermMatch {
  term: string;
  index: number;
  end: number;
  kind: VagueKind;
}

function listRegex(phrases: string[], flags = 'i'): RegExp {
  const parts = phrases
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((p) => p.replace(/ /g, '\\s+'));
  return new RegExp(`(?:${parts.join('|')})`, flags);
}

function matchesToTerms(text: string, re: RegExp, kind: VagueKind): TermMatch[] {
  const out: TermMatch[] = [];
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  for (const m of text.matchAll(g)) {
    const idx = m.index ?? 0;
    const term = m[0];
    if (!term) continue;
    out.push({ term: term.trim(), index: idx, end: idx + term.length, kind });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Hedges                                                              */
/* ------------------------------------------------------------------ */

const HEDGE_PHRASES = [
  'maybe',
  'might',
  'perhaps',
  'possibly',
  'could',
  'thinking about',
  'thinking of',
  'not sure',
  'unsure',
  'considering',
  'wondering',
  'ideally',
  'hopefully',
  'optionally',
  'optional',
  'nice to have',
  'if possible',
  'if needed',
  'if necessary',
  'as needed',
  'tbd',
  'to be decided',
  'to be confirmed',
  'to decide',
  "we['’]?ll see",
  'see how it goes',
  'sometime',
  'eventually',
  'would be nice',
  'we are not certain',
  "not certain",
  'depends',
  'it depends',
  'mostly',
  'kind of',
  'sort of',
  'something like',
  // Hindi / Hinglish hedges
  'shayad',
  'shayyad',
  'lagbhag',
  'lag bhag',
  'agar ho sake',
  'ho sake to',
  'ho sake',
];

const HEDGE_RE = new RegExp(
  `\\b(?:${HEDGE_PHRASES.slice()
    .sort((a, b) => b.length - a.length)
    .map((p) => p.replace(/ /g, '\\s+'))
    .join('|')})\\b`,
  'gi'
);

const HEDGE_ESTIMATE_RE = /\b(?:around|about|approx\.?|approximately|roughly|circa|more or less|or so|give or take)\b/gi;

export function findAllHedges(
  text: string,
  opts: { estimates?: boolean } = {}
): TermMatch[] {
  const terms: TermMatch[] = matchesToTerms(text, HEDGE_RE, 'generic');
  if (opts.estimates) {
    terms.push(...matchesToTerms(text, HEDGE_ESTIMATE_RE, 'generic').map((t) => ({ ...t, kind: 'generic' as VagueKind })));
  }
  terms.sort((a, b) => a.index - b.index);
  return terms;
}

export function findHedge(
  text: string,
  opts: { estimates?: boolean } = {}
): TermMatch | null {
  return findAllHedges(text, opts)[0] ?? null;
}

export function isEstimateTerm(re: RegExp, term: string): boolean {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  for (const m of term.matchAll(g)) {
    if ((m.index ?? 0) === 0) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Vague terms                                                         */
/* ------------------------------------------------------------------ */

const STYLE_WORDS = [
  'modern',
  'simple',
  'premium',
  'clean',
  'minimal(?:ist)?',
  'professional',
  'elegant',
  'sleek',
  'beautiful',
  'nice',
  'pretty',
  'attractive',
  'engaging',
  'user[- ]friendly',
  'intuitive',
  'seamless',
  'stunning',
  'classy',
  'luxur(?:y|ious)',
  'high[- ]end',
  'cutting[- ]edge',
  'innovative',
  'creative',
  'fresh',
  'vibrant',
  'playful',
  'bold',
  'corporate',
  'cool',
  'polished',
  'slick',
  'gorgeous',
  'amazing',
  'world[- ]class',
  'state[- ]of[- ]the[- ]art',
  'eye[- ]catching',
  'appealing',
  'upscale',
  'rustic',
  'artisanal',
  'memorable',
  'timeless',
  'sophisticated',
  'funky',
  'trendy',
  'aesthetic',
  'awesome',
  'great',
  'good',
];

const STYLE_SINGLE_RE = new RegExp(`\\b(?:${STYLE_WORDS.join('|')})\\b`, 'gi');
const STYLE_COMPOUND_RE =
  /\b(?:simple|clean|minimal(?:ist)?|modern)\s*(?:and|&)\s*(?:premium|modern|elegant|professional|minimal(?:ist)?|sleek|beautiful|clean|simple)\b/gi;

const URGENCY_PHRASES = [
  'as soon as possible',
  'as early as possible',
  'as quickly as possible',
  'as soon as you can',
  'at the earliest',
  'in the near future',
  'sometime soon',
  'right away',
  'immediately',
  'by yesterday',
  'a\\.?s\\.?a\\.?p\\b',
  'asap',
  'quickly',
  'quick(?!\\s+question)',
  'fast(?!\\s+food)',
  'soon',
  'urgent(?:ly)?',
  'tomorrow',
  'tonight',
  'today',
  'this week',
  'this month',
  'next week',
  'next month',
  'next year',
  'this weekend',
  'end of (?:the )?(?:week|month|day)',
  'end of (?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)',
  '(?:by|before|until|in)\\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b(?!\\s+\\d{1,2}(?:st|nd|rd|th)?\\b)',
  '(?:by|before|until|in)\\s+(?:spring|summer|autumn|fall|winter|20\\d{2}(?!-\\d{2}-\\d{2}))\\b',
  '\\bQ[1-4](?:\\s+20\\d{2})?\\b',
  '(?:by\\s+)?(?:this|next)\\s+quarter\\b',
  'by (?:this |next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)',
  '(?:on\\s+)?this (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)',
  'next (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)',
  'next (?:week|month|year|weekend)',
  '(?:in|within)\\s+(?:a|one|two|three|four|five|six|seven|eight|nine|ten|\\d+)\\s+(?:days?|weeks?|months?)',
  '(?:in|within)\\s+a\\s+(?:few|couple of)\\s+(?:days?|weeks?|months?)',
  '(?:a|one|two|three|four|five|six|seven|eight|nine|ten|\\d+)\\s+(?:days?|weeks?|months?)\\s+(?:from now|from today|from then)',
  // Festivals are not calendar dates — "before Diwali" still needs an exact day.
  '(?:by|before|until|till|in|for|around)\\s+(?:this\\s+|next\\s+)?(?:diwali|deepavali|holi|eid|christmas|navratri|navaratri|durga\\s+puja|dussehra|dasara|raksha\\s+bandhan|karwa\\s+chauth|ganesh\\s+chaturthi|onam|pongal|baisakhi|vaisakhi|lohri|janmashtami|ramzan|ramadan|muharram|makar\\s+sankranti|ugadi|gudi\\s+padwa|bhai\\s+dooj|chhath|new\\s+year|black\\s+friday|cyber\\s+monday)\\b',
];
const URGENCY_RE = listRegex(URGENCY_PHRASES, 'gi');

const BUDGET_STRONG_PHRASES = [
  'not too expensive',
  'not expensive',
  'some budget',
  'within (?:our|the|my) budget',
  'budget[- ]friendly',
  'low[- ]cost',
  'cost[- ]effective',
  'value for money',
  'tight budget',
  'small budget',
  'limited budget',
  'whatever it takes',
  'affordable',
  'cheap',
  'inexpensive',
  'economical',
];
const BUDGET_STRONG_RE = listRegex(BUDGET_STRONG_PHRASES, 'gi');
const BUDGET_CONTEXT_PHRASES = [
  'reasonable',
  'flexible',
  'competitive',
  'fair price',
  'flexible budget',
  'open budget',
  'market rate',
  'standard rates?',
];
const BUDGET_CONTEXT_RE = listRegex(BUDGET_CONTEXT_PHRASES, 'gi');
const BUDGET_CONTEXT_WORDS_RE = /\b(?:budget|price|pricing|cost|costs|pay|paying|spend|spending|money|quote|fee|fees|charge|charges|afford)\b/i;

const SCOPE_VAGUE_PHRASES = [
  '(?:a few|some|several|lots of|loads of|tons of|multiple|various|a bunch of|a handful of|many)\\s+(?:pages?|screens?|sections?)',
  'a (?:small|big|large|huge)\\s+(?:site|website|app|project)',
  'and other things',
  'something like that',
  'whatever works',
  'full package',
  'the whole thing',
  'and so on',
  'and more',
  'etc\\.?',
  'everything',
];
const SCOPE_VAGUE_RE = listRegex(SCOPE_VAGUE_PHRASES, 'gi');

const GENERIC_VAGUE_RE = /\b(?:appropriate|suitable|as required|to be determined|tbd|etc\.?|something|stuff|things?)\b/gi;

export function findStyleVague(text: string): TermMatch[] {
  const out: TermMatch[] = [];
  const used: { start: number; end: number }[] = [];
  for (const m of text.matchAll(STYLE_COMPOUND_RE)) {
    const i = m.index ?? 0;
    out.push({ term: m[0], index: i, end: i + m[0].length, kind: 'style' });
    used.push({ start: i, end: i + m[0].length });
  }
  for (const m of text.matchAll(STYLE_SINGLE_RE)) {
    const i = m.index ?? 0;
    const e = i + m[0].length;
    if (used.some((u) => i < u.end && e > u.start)) continue;
    // Skip lowercase "great" in "great!"? Still vague; keep.
    out.push({ term: m[0], index: i, end: e, kind: 'style' });
  }
  out.sort((a, b) => a.index - b.index);
  return out;
}

export function findAllUrgencyVague(text: string): TermMatch[] {
  return matchesToTerms(text, URGENCY_RE, 'urgency').sort((a, b) => a.index - b.index);
}

export function findUrgencyVague(text: string): TermMatch | null {
  return findAllUrgencyVague(text)[0] ?? null;
}

export function findAllBudgetVague(text: string): TermMatch[] {
  const strong = matchesToTerms(text, BUDGET_STRONG_RE, 'budget');
  const contextual = BUDGET_CONTEXT_WORDS_RE.test(text)
    ? matchesToTerms(text, BUDGET_CONTEXT_RE, 'budget')
    : [];
  const all = [...strong, ...contextual].sort((a, b) => a.index - b.index);
  const kept: TermMatch[] = [];
  for (const m of all) {
    if (kept.some((k) => m.index < k.end && m.end > k.index)) continue;
    kept.push(m);
  }
  return kept;
}

export function findBudgetVague(text: string): TermMatch | null {
  return findAllBudgetVague(text)[0] ?? null;
}

export function findAllScopeVague(text: string): TermMatch[] {
  return matchesToTerms(text, SCOPE_VAGUE_RE, 'scope').sort((a, b) => a.index - b.index);
}

export function findScopeVague(text: string): TermMatch | null {
  return findAllScopeVague(text)[0] ?? null;
}

export function findAllGenericVague(text: string): TermMatch[] {
  return matchesToTerms(text, GENERIC_VAGUE_RE, 'generic').sort((a, b) => a.index - b.index);
}

export function findGenericVague(text: string): TermMatch | null {
  return findAllGenericVague(text)[0] ?? null;
}

/** Look for vague wording inside a quoted span. */
export function findVagueInQuote(quote: string): TermMatch | null {
  const scope = findScopeVague(quote);
  if (scope) return scope;
  const budget = findBudgetVague(quote);
  if (budget) return budget;
  const urgency = findUrgencyVague(quote);
  if (urgency) return urgency;
  const style = findStyleVague(quote);
  if (style.length > 0) return style[0];
  const generic = findGenericVague(quote);
  if (generic) return generic;
  return null;
}

/* ------------------------------------------------------------------ */
/* Negation                                                            */
/* ------------------------------------------------------------------ */

const NEGATION_RE =
  /\b(?:not|never|without|no|none|don['’]?t|do\s+not|doesn['’]?t|does\s+not|won['’]?t|will\s+not|isn['’]?t|aren['’]?t|can['’]?t|cannot|can\s+not|exclude[ds]?|excluding|skip|avoid|drop|cut)\b/gi;

const PROTECTED_NEGATION_RE =
  /\b(?:no|not)\s+(?:more\s+than|less\s+than|later\s+than|earlier\s+than|fewer\s+than|only|just|problem|worries|worry|issue|issues|sure|yet)\b/gi;

export function findNegation(
  clause: string,
  quoteStart: number,
  quoteEnd: number
): TermMatch | null {
  const protectedSpans: { start: number; end: number }[] = [];
  for (const m of clause.matchAll(PROTECTED_NEGATION_RE)) {
    const i = m.index ?? 0;
    protectedSpans.push({ start: i, end: i + m[0].length });
  }
  const candidates: TermMatch[] = [];
  for (const m of clause.matchAll(NEGATION_RE)) {
    const i = m.index ?? 0;
    const e = i + m[0].length;
    if (protectedSpans.some((p) => i < p.end && e > p.start)) continue;
    const term = m[0];
    const inside = i >= quoteStart && e <= quoteEnd;
    const before = e <= quoteStart && quoteStart - e <= 55;
    const afterRaw = clause.slice(e);
    const after =
      i >= quoteEnd &&
      i - quoteEnd <= 15 &&
      /^\s+(?:needed|required|included|wanted|necessary|part of|in scope|for now|at launch)\b/i.test(
        afterRaw
      );
    if (inside || before || after) {
      candidates.push({ term, index: i, end: e, kind: 'generic' });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const da = Math.min(Math.abs(quoteStart - a.end), Math.abs(a.index - quoteEnd));
    const db = Math.min(Math.abs(quoteStart - b.end), Math.abs(b.index - quoteEnd));
    return da - db;
  });
  return candidates[0];
}

/* ------------------------------------------------------------------ */
/* Evidence assessment                                                 */
/* ------------------------------------------------------------------ */

export interface AssessedEvidence {
  state: 'confirmed' | 'unclear';
  reason: string;
  flags: string[];
}

function vagueReason(kind: VagueKind, term: string, field: FieldKey, quote: string): string {
  const shown = quote.length <= 44 && kind !== 'generic' ? quote : term;
  if (kind === 'style') return `Vague design term (“${shown}”) — needs references`;
  if (kind === 'urgency') return `Vague urgency (“${shown}”) — no calendar date`;
  if (kind === 'budget') return `Vague budget term (“${shown}”) — no range`;
  if (kind === 'scope') return `Vague quantity (“${shown}”) — no page count`;
  if (field === 'style') return `Vague design term (“${shown}”) — needs references`;
  return `Vague term (“${shown}”) — needs specifics`;
}

function clauseForQuote(sentence: string, localStart: number, localEnd: number) {
  // Inline clauseAround to avoid circular import surprises.
  const cuts: { start: number; end: number }[] = [];
  const re = /;|[—–]|,\s+|\s+\b(?:but|however|though|although|while)\b\s+/gi;
  for (const m of sentence.matchAll(re)) {
    cuts.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  const clauses: { start: number; end: number; text: string }[] = [];
  let start = 0;
  const push = (a: number, b: number) => {
    let s = a;
    let e = b;
    while (s < e && /\s/.test(sentence[s])) s++;
    while (e > s && /\s/.test(sentence[e - 1])) e--;
    if (e > s) clauses.push({ start: s, end: e, text: sentence.slice(s, e) });
  };
  for (const c of cuts) {
    push(start, c.start);
    start = c.end;
  }
  push(start, sentence.length);
  const containing = clauses.find((c) => localStart >= c.start && localEnd <= c.end);
  return containing ?? { start: 0, end: sentence.length, text: sentence };
}

/**
 * The server-side decision rule from the plan:
 *  - quote not found -> caller drops it
 *  - hedged / vague / negated -> Unclear
 *  - otherwise -> Confirmed
 * The model's proposed state is never trusted.
 */
export function assessEvidence(
  field: FieldKey,
  quote: string,
  sentence: string,
  sentenceStartAbs: number,
  quoteAbsStart: number
): AssessedEvidence {
  const localStart = Math.max(0, quoteAbsStart - sentenceStartAbs);
  const localEnd = localStart + quote.length;
  const clause = clauseForQuote(sentence, localStart, localEnd);
  const qStartInClause = Math.max(0, localStart - clause.start);
  const qEndInClause = qStartInClause + quote.length;

  const flags: string[] = [];

  // 1. Hedges in the local clause (estimates only matter for numbers/dates/pages)
  const estimateFields: FieldKey[] = ['deadline', 'budget', 'pages'];
  const hedge = findHedge(clause.text, { estimates: estimateFields.includes(field) });

  // 2. Negation near the quote inside its clause
  const negation = findNegation(clause.text, qStartInClause, qEndInClause);

  // 3. Field-specific vague wording in the clause
  const urgency = field === 'deadline' ? findUrgencyVague(clause.text) : null;
  const budget = field === 'budget' ? findBudgetVague(clause.text) : null;
  const scope = field === 'pages' ? findScopeVague(clause.text) : null;

  // 4. Vague wording inside the quote itself
  const vagueQuote = findVagueInQuote(quote);

  for (const t of [hedge, negation, urgency, budget, scope, vagueQuote]) {
    if (t && !flags.includes(t.term)) flags.push(t.term);
  }

  let state: 'confirmed' | 'unclear' = 'confirmed';
  let reason = 'Stated directly in the request.';

  if (urgency) {
    state = 'unclear';
    reason = vagueReason('urgency', urgency.term, field, quote);
  } else if (budget) {
    state = 'unclear';
    reason = vagueReason('budget', budget.term, field, quote);
  } else if (scope) {
    state = 'unclear';
    reason = vagueReason('scope', scope.term, field, quote);
  } else if (hedge) {
    state = 'unclear';
    const isEstimate =
      estimateFields.includes(field) &&
      /\b(?:around|about|approx\.?|approximately|roughly|circa|more or less|or so|give or take)\b/i.test(
        hedge.term
      );
    if (isEstimate) {
      reason = `Estimated figure (“${hedge.term}”) — confirm the exact number`;
    } else {
      reason = `Hedged with “${hedge.term}”`;
    }
  } else if (negation) {
    state = 'unclear';
    reason = `Negated with “${negation.term}” — confirm if excluded`;
  } else if (vagueQuote) {
    state = 'unclear';
    reason = vagueReason(vagueQuote.kind, vagueQuote.term, field, quote);
  }

  return { state, reason, flags };
}

import { z } from 'zod';
import { DEFAULT_QUESTIONS, FIELD_BY_KEY, FIELD_DEFS, priorityForScore } from './fields';
import {
  assessEvidence,
  findAllBudgetVague,
  findAllGenericVague,
  findAllHedges,
  findAllScopeVague,
  findAllUrgencyVague,
  findStyleVague,
} from './patterns';
import { cleanPhrase, findSentence, locateQuote, normaliseForCompare, splitSentences } from './text';
import {
  AnalysisResult,
  BriefField,
  EngineMode,
  Evidence,
  FIELD_KEYS,
  FieldKey,
  FieldState,
  FlaggedTerm,
  QuestionPriority,
} from './types';
import { humaniseQuote, TO_BE_CONFIRMED } from './values';

/* ------------------------------------------------------------------ */
/* Public helpers                                                      */
/* ------------------------------------------------------------------ */

export interface RawAiItem {
  field: FieldKey;
  quote: string;
}

export const AiItemSchema = z.object({
  field: z.enum(FIELD_KEYS),
  quote: z.string().trim().min(2).max(320),
});

export const AiExtractionSchema = z.object({
  items: z.array(z.unknown()).max(60),
});

export interface AnalyzeOptions {
  /** Raw items from the model. Only `field` + `quote` is ever trusted. */
  aiItems?: unknown[];
  engine?: EngineMode;
  model?: string | null;
  fallbackReason?: string | null;
  startedAt?: number;
}

interface Candidate {
  field: FieldKey;
  quote: string;
  source: 'ai' | 'rules';
  startHint?: number;
}

const MULTI_QUESTION_FIELDS = new Set<FieldKey>(['features', 'deliverable', 'content', 'style']);

/* ------------------------------------------------------------------ */
/* Text helpers                                                        */
/* ------------------------------------------------------------------ */

const MONTHS =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

const DELIVERABLE_RE =
  /\b(?:(?:e-?commerce|online)\s+(?:store|shop|website)|(?:mobile|web)\s+app|landing\s+page|web\s?site|booking\s+(?:system|platform|app)|dashboard|application|platform|portfolio|website|system|app|mvp)\b/gi;

// Bare nouns like "site", "store" or "shop" are only deliverables when the
// client asks for one ("we need a site") — not in "when the site loads".
const DELIVERABLE_BARE_RE =
  /\b(?:need|needs|want|wants|looking\s+for|build|create|design|develop|make|require|redesign|launch)\s+(?:us\s+|me\s+)?(?:(?:a|an|the|our|my)\s+)?(?:(?:modern|simple|premium|new|minimal(?:ist)?|professional|unique|custom|complete|full|fresh|small|online|e-?commerce|responsive)\s+)*(site|shop|store)\b/gi;

// "logo" is only a deliverable when the client asks for one — not when they
// mention an existing logo they will send as an asset.
const DELIVERABLE_LOGO_RE =
  /\b(?:need|needs|want|wants|looking\s+for|build|create|design|develop|make|require|redesign)\s+(?:us\s+|me\s+)?(?:(?:a|an|the|our|my)\s+)?(?:(?:modern|simple|premium|new|minimal(?:ist)?|professional|unique|custom|complete|full|fresh)\s+)*(logo|brand\s+identity)\b/gi;

const PAGES_NUM_RE =
  /\b(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:-\s*)?(?:pages?|screens?)\b/gi;

const PAGES_VAGUE_RE =
  /\b(?:a\s+few|some|several|lots\s+of|loads\s+of|multiple|various|many|a\s+handful\s+of|a\s+couple\s+of)\s+(?:pages?|screens?)\b/gi;

const FEATURE_TRIGGER_RE =
  /\b(?:(?:it\s+)?(?:needs?|requires?|must\s+(?:have|include)|should\s+(?:have|include)|will\s+(?:have|include)|could\s+(?:have|include)|has\s+to\s+(?:have|include)|needs?\s+to\s+(?:have|include)|includes?|including|featuring|with)|features?\s*:)\s+/gi;

const PAGE_SCOPE_ONLY_RE =
  /^(?:(?:few|couple\s+of|handful\s+of|some|several|multiple|various|many|\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:-\s*)?)?(?:pages?|screens?)$/i;

const FEATURE_HEDGE_TRIGGER_RE =
  /(?:^|[.;!?\n]\s*|,\s*|\band\s+)(?:also,?\s*)?(?:maybe|perhaps|possibly|optionally)\s+/gi;

const FEATURE_STOPWORD_RE =
  /\b(?:budget|price|pricing|cost|costs|quote|fee|money|brand|company|business|launch|launched|go[- ]live|asap|soon|urgent(?:ly)?|tomorrow|today|tonight|deadline)\b/i;

const DELIVERABLE_ONLY_RE =
  /^(?:(?:a|an|the|our|my)\s+)?(?:(?:\d+\s*-?\s*page|modern|simple|premium|new|responsive|professional|custom|small|e-commerce|ecommerce|online|mobile|web)\s+)*(?:website|web\s?site|online\s+store|store|shop|mobile\s+app|web\s+app|app|application|landing\s+page|logo|brand\s+identity|booking\s+(?:system|platform|app)|platform|dashboard|portfolio|system|mvp)$/i;

const CLIENT_SEND_RE =
  /\b(?:we(?:['’]?ll|\s+will|\s+can|\s+would|\s+are\s+going\s+to)?|i(?:['’]?ll|\s+will|\s+can|\s+would)?|client\s+(?:will|can))\s+(?:send|share|provide|supply|give|hand\s+over|email)\b[^.;!?\n]*/gi;

const CLIENT_HAS_RE =
  /\b(?:we|i|client)\s+(?:already\s+)?(?:have|has)\s+(?:(?:a|an|the|our|some|plenty\s+of)\s+)?[^.;!?\n]*?\b(?:logo|photos?|images?|pictures?|brand\s+(?:guidelines?|assets?|kit)|copy|videos?)\b[^.;!?\n]*/gi;

const CLIENT_LACKS_RE =
  /\b(?:we|i|client)\s+(?:don['’]?t|do\s+not|doesn['’]?t|does\s+not|won['’]?t|will\s+not|can['’]?t|cannot|can\s+not)\s+(?:have|send|share|provide|supply|give)\s+(?:a\s+|an\s+|the\s+|any\s+|our\s+)?(?:logo|photos?|images?|pictures?|brand\s+(?:guidelines?|assets?|kit)|copy|content|videos?)\b[^.;!?\n]*/gi;

const BUILDER_WRITES_RE =
  /\byou(?:['’]?ll|\s+will|\s+need\s+to|\s+should|\s+can)?\s+(?:to\s+)?(?:write|draft|create|prepare)\s+(?:the\s+|our\s+|a\s+)?(?:copy|content|text)\b[^.;!?\n]*/gi;

const CLIENT_WRITES_RE =
  /\b(?:we|i)(?:['’]?ll|\s+will|\s+can|\s+shall)?\s+(?:write|draft|create|prepare)\s+(?:the\s+|our\s+|a\s+)?(?:copy|content|text)\b[^.;!?\n]*/gi;

const STYLE_HINT_RE =
  /\b(?:modern|simple|premium|clean|minimal(?:ist)?|professional|elegant|sleek|beautiful|nice|pretty|attractive|engaging|user[- ]friendly|intuitive|seamless|stunning|classy|luxur(?:y|ious)|high[- ]end|cutting[- ]edge|innovative|creative|fresh|vibrant|playful|bold|corporate|cool|polished|slick|gorgeous|amazing|world[- ]class|state[- ]of[- ]the[- ]art|eye[- ]catching|appealing|upscale|rustic|artisanal|memorable|timeless|sophisticated|funky|trendy|aesthetic|awesome|great|good|like\s+\w|colou?rs?)\b/i;

const STYLE_WORD = '(?:modern|clean|simple|minimal(?:ist)?|professional|elegant|sleek|beautiful|nice|playful|bold|vibrant|premium|luxur(?:y|ious)|funky|trendy|rustic|corporate|cool|fresh|calm|warm|dark|bright|minimalistic)';

const DATE_PREFIX = '(?:(?:by|before|until|no\\s+later\\s+than|due(?:\\s+on)?|on|for)\\s+)?';

const DATE_RE = new RegExp(
  `\\b${DATE_PREFIX}(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})\\s+\\d{2,4}|(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2})\\b`,
  'gi'
);

const NUM = '\\d[\\d,]*(?:\\.\\d+)?(?:\\s?(?:k|m|thousand|million))?';
const AMOUNT = `(?:[$€£₹]\\s?${NUM}|\\b(?:USD|EUR|GBP|INR|AUD|CAD)\\s?${NUM}|\\b${NUM}\\s?(?:USD|EUR|GBP|INR|AUD|CAD|dollars?|pounds?|euros?|rupees?)\\b)`;
const RANGE = `${AMOUNT}(?:\\s*(?:-|–|—|\\bto\\b|\\band\\b)\\s*${AMOUNT})?`;
const BUDGET_EXPLICIT_RE = new RegExp(
  `\\b(?:budget|price|spend|pay|paying|quote|fee)(?:\\s+range)?(?:\\s*(?:is|are|of|:))?\\s*(?:around|about|roughly|approximately|approx\\.?)?\\s*(?:a\\s+)?(?:between\\s+)?${RANGE}`,
  'gi'
);
const BUDGET_RANGE_RE = new RegExp(
  `(?<![\\w])(?:between\\s+)?${AMOUNT}\\s*(?:-|–|—|\\bto\\b|\\band\\b)\\s*${AMOUNT}(?![\\w])`,
  'gi'
);
const BUDGET_CURRENCY_RE = new RegExp(`(?<![\\w])${AMOUNT}`, 'gi');
const BUDGET_ABSENCE_RE =
  /\b(?:(?:we|i|client)\s+)?(?:don['’]?t|do\s+not|doesn['’]?t|does\s+not|haven['’]?t|have\s+not|have\s+no|has\s+no|no)\s+(?:have\s+)?(?:a\s+|any\s+|set\s+|fixed\s+|defined\s+)?budget(?:\s+range)?(?:\s+yet)?\b/gi;

const SIGNOFF_RE =
  /\b(?:sign[-\s]?off|sign\s+it\s+off)\s+(?:when|once|if|after|:)\s+([^.;!?\n]+)|\b(?:done|complete|finished|ready|accepted|signed\s+off)\s+(?:when|once)\s+([^.;!?\n]+)|\bacceptance\s+criteria\s*(?:is|are|:)?\s*([^.;!?\n]+)|\bdefinition\s+of\s+done\s*(?:is|:)?\s*([^.;!?\n]+)/gi;

const SIGNOFF_BEFORE_RE =
  /\b([^.;!?\n]+?)\s+must\s+work\s+before\s+(?:we\s+|you\s+)?sign[-\s]?off\b/gi;

const AUDIENCE_FOR_RE =
  /\bfor\s+(?:(?:our|my|the)\s+)?(?:[a-z][a-z-]*\s+){0,3}(?:gym\s+members?|members?|customers?|clients?|students?|small\s+business\s+owners?|business\s+owners?|tourists?|visitors?|patients?|shoppers?|users?|buyers?|parents?|kids|children|professionals?|freelancers?|beginners?|fans?|guests?|diners?|readers?|subscribers?|attendees?|participants?|residents?|homeowners?|renters?|employees?|staff|teams?|teachers?|doctors?|runners?|athletes?|families)\b/gi;

const AUDIENCE_PHRASE_RE =
  /\b(?:aimed\s+at|targeted\s+at|designed\s+for|built\s+for|intended\s+for|made\s+for|target\s+audience(?:\s+is)?|audience(?:\s+is)?)\s*:?\s+([^.;!?\n]+)/gi;

const GOAL_RE =
  /\b(?:(?:our|the|my)\s+)?(?:goal|aim|objective|mission|purpose)\s+(?:is|:)\s+(?:to\s+)?[^.;!?\n]+|\b(?:so\s+that|in\s+order\s+to)\s+[^.;!?\n]+/gi;

function execAll(text: string, re: RegExp): RegExpExecArray[] {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  const out: RegExpExecArray[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(text)) !== null) {
    if (m[0].length === 0) g.lastIndex += 1;
    out.push(m);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Rules extractors                                                    */
/* ------------------------------------------------------------------ */

function extractDeliverable(text: string, add: (c: Candidate) => void) {
  for (const m of execAll(text, DELIVERABLE_RE)) {
    add({ field: 'deliverable', quote: m[0], source: 'rules', startHint: m.index });
  }
  for (const m of execAll(text, DELIVERABLE_BARE_RE)) {
    add({
      field: 'deliverable',
      quote: m[1],
      source: 'rules',
      startHint: m.index + m[0].lastIndexOf(m[1]),
    });
  }
  for (const m of execAll(text, DELIVERABLE_LOGO_RE)) {
    add({
      field: 'deliverable',
      quote: m[1],
      source: 'rules',
      startHint: m.index + m[0].lastIndexOf(m[1]),
    });
  }
}

function extractPages(text: string, add: (c: Candidate) => void) {
  for (const m of execAll(text, PAGES_NUM_RE)) {
    add({ field: 'pages', quote: m[0], source: 'rules', startHint: m.index });
  }
  for (const m of execAll(text, PAGES_VAGUE_RE)) {
    add({ field: 'pages', quote: m[0], source: 'rules', startHint: m.index });
  }
}

function cleanFeaturePiece(raw: string): string {
  return raw
    .replace(/^[\s,;:–—-]+/, '')
    .replace(/^(?:also|and|plus|then)\s+/i, '')
    .replace(/^(?:maybe|perhaps|possibly|optionally|ideally|hopefully)\s+/i, '')
    .replace(/\s+(?:maybe|perhaps|possibly|optionally|ideally|hopefully)\s*$/i, '')
    .replace(/^(?:a|an|the|our|my|some)\s+/i, '')
    .replace(/[\s,;:–—-]+$/, '')
    .trim();
}

function looksLikeFeature(piece: string): boolean {
  const raw = piece.trim();
  if (!raw) return false;
  if (/^(?:it|we|they|i|you|he|she|there|this|that|these|those)\b/i.test(raw)) return false;
  if (DELIVERABLE_ONLY_RE.test(raw)) return false;
  if (FEATURE_STOPWORD_RE.test(raw)) return false;
  const cleaned = cleanFeaturePiece(raw);
  if (cleaned.length < 2 || cleaned.length > 70) return false;
  if (cleaned.split(/\s+/).length > 9) return false;
  if (PAGE_SCOPE_ONLY_RE.test(cleaned)) return false;
  if (/\b(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*-?\s*(?:pages?|screens?)\b/i.test(cleaned)) {
    return false;
  }
  if (DELIVERABLE_ONLY_RE.test(cleaned)) return false;
  if (STYLE_HINT_RE.test(cleaned) && !/\b(?:form|page|system|portal|section|calculator|booking|payment|store|shop|dashboard|search|chat|feed|gallery|blog|newsletter|login|signup|sign-up|account|profile|cart|checkout|notification|notifications|api|integration|filter|filters|map|calendar|quiz|order|orders|subscription)\b/i.test(cleaned)) {
    return false;
  }
  return true;
}

function addFeatureTail(text: string, tailStart: number, add: (c: Candidate) => void) {
  const tail = text.slice(tailStart);
  const boundary = tail.match(
    /^([^.;!?\n]*?)(?=\s*(?:[.;!?\n]|,\s*(?:but|however|though|although|while)\b|\s+(?:by|within|before|for|from|under|around|per|with|including)\s+|$))/i
  );
  if (!boundary) return;
  const segment = boundary[1];
  if (!segment.trim()) return;
  // Require whitespace after a comma so thousands separators like "$4,500" stay intact.
  const splitRe = /,\s+|\s+\band\b\s+|\s*&\s*|\s+\bplus\b\s+|\s+\balso\b\s+/gi;
  let cursor = 0;
  for (const m of execAll(segment, splitRe)) {
    addFeaturePiece(segment.slice(cursor, m.index), tailStart + cursor, add);
    cursor = m.index + m[0].length;
  }
  addFeaturePiece(segment.slice(cursor), tailStart + cursor, add);
}

function addFeaturePiece(rawPiece: string, absStart: number, add: (c: Candidate) => void) {
  const piece = rawPiece.trim();
  if (!looksLikeFeature(piece)) return;
  // Find where the trimmed piece starts so the hint points inside it.
  const lead = rawPiece.length - rawPiece.trimStart().length;
  const quote = cleanFeaturePiece(piece);
  if (!looksLikeFeature(quote)) return;
  add({ field: 'features', quote, source: 'rules', startHint: absStart + lead });
}

function extractFeatures(text: string, add: (c: Candidate) => void) {
  // Triggered phrases: "needs X", "with X", "including X", ...
  const triggers = new RegExp(FEATURE_TRIGGER_RE.source, 'gi');
  let tm: RegExpExecArray | null;
  while ((tm = triggers.exec(text)) !== null) {
    const tailStart = tm.index + tm[0].length;
    addFeatureTail(text, tailStart, add);
  }
  // Stand-alone hedged possibilities: "Also, maybe a blog and a contact form."
  const hedges = new RegExp(FEATURE_HEDGE_TRIGGER_RE.source, 'gi');
  let hm: RegExpExecArray | null;
  while ((hm = hedges.exec(text)) !== null) {
    const tailStart = hm.index + hm[0].length;
    addFeatureTail(text, tailStart, add);
  }
}

function extractContent(text: string, add: (c: Candidate) => void) {
  for (const re of [CLIENT_SEND_RE, CLIENT_HAS_RE, CLIENT_LACKS_RE, BUILDER_WRITES_RE, CLIENT_WRITES_RE]) {
    for (const m of execAll(text, re)) {
      const quote = m[0].replace(/[\s,;:–—-]+$/, '');
      if (quote.length <= 220) {
        add({ field: 'content', quote, source: 'rules', startHint: m.index });
      }
    }
  }
}

function extractStyle(text: string, add: (c: Candidate) => void) {
  // "feel simple and premium" / "look like Airbnb" / "look modern"
  const feelRe = /\b(?:feel|feels|look|looks)\s+([^.,;!?\n]+)/gi;
  for (const m of execAll(text, feelRe)) {
    const rawTail = m[1].trim();
    if (!rawTail || rawTail.length > 70) continue;
    const quote = rawTail.replace(/[\s,;:–—-]+$/, '');
    const tailStart = m.index + m[0].indexOf(m[1]);
    // "looking" is not matched; guard against non-style tails like "look at".
    if (/^(?:at|forward|into|through|around|up|for|back)\b/i.test(quote)) continue;
    if (quote.split(/\s+/).length > 9) continue;
    add({ field: 'style', quote, source: 'rules', startHint: tailStart });
  }
  // "design should be minimal" / "style is clean" / "design: bold"
  const designRe = new RegExp(
    `\\b(?:design|style|look|feel|vibe|aesthetic|website|site)\\s+(?:should\\s+(?:be|feel|look)|must\\s+(?:be|feel|look)|is|:)\\s+([^.,;!?\\n]+)`,
    'gi'
  );
  for (const m of execAll(text, designRe)) {
    const rawTail = m[1].trim();
    if (!rawTail || rawTail.length > 70 || !STYLE_HINT_RE.test(rawTail)) continue;
    add({
      field: 'style',
      quote: rawTail.replace(/[\s,;:–—-]+$/, ''),
      source: 'rules',
      startHint: m.index + m[0].indexOf(m[1]),
    });
  }
  // "with a clean, professional design"
  const adjDesignRe = new RegExp(`\\b(${STYLE_WORD}(?:(?:\\s*,\\s*|\\s+and\\s+|\\s+)${STYLE_WORD})*)\\s+(?:look|feel|style|design|vibe|aesthetic)\\b`, 'gi');
  for (const m of execAll(text, adjDesignRe)) {
    add({ field: 'style', quote: m[1], source: 'rules', startHint: m.index });
  }
  // "inspired by Stripe" / "similar to Notion"
  const refRe = /\b(?:inspired\s+by|similar\s+to)\s+([^.;!?\n]+)/gi;
  for (const m of execAll(text, refRe)) {
    const quote = m[0].replace(/[\s,;:–—-]+$/, '');
    if (quote.length <= 100) add({ field: 'style', quote, source: 'rules', startHint: m.index });
  }
  // "References: ..."
  const listRe = /\breferences?\s*:\s*([^.;!?\n]+)/gi;
  for (const m of execAll(text, listRe)) {
    add({ field: 'style', quote: m[0].trim(), source: 'rules', startHint: m.index });
  }
  // "Colors: blue and gold" / "brand colours are ..."
  const colorRe = /\b(?:brand\s+)?colou?rs?(?:\s+scheme)?\s*(?::|is|are|should\s+be|will\s+be)\s+([^.;!?\n]+)/gi;
  for (const m of execAll(text, colorRe)) {
    const tail = m[1].trim().replace(/[\s,;:–—-]+$/, '');
    if (tail && tail.length <= 70) {
      add({ field: 'style', quote: tail, source: 'rules', startHint: m.index + m[0].indexOf(m[1]) });
    }
  }
}

function extractDeadline(text: string, add: (c: Candidate) => void) {
  for (const m of execAll(text, DATE_RE)) {
    add({ field: 'deadline', quote: m[0], source: 'rules', startHint: m.index });
  }
  for (const m of findAllUrgencyVague(text)) {
    add({ field: 'deadline', quote: m.term, source: 'rules', startHint: m.index });
  }
}

function extractBudget(text: string, add: (c: Candidate) => void) {
  const spans: { start: number; end: number }[] = [];
  const addIfFree = (field: FieldKey, quote: string, start: number, end: number) => {
    if (spans.some((s) => start < s.end && end > s.start)) return;
    spans.push({ start, end });
    add({ field, quote, source: 'rules', startHint: start });
  };

  for (const m of execAll(text, BUDGET_EXPLICIT_RE)) {
    addIfFree('budget', m[0].replace(/[\s,;:–—-]+$/, ''), m.index, m.index + m[0].length);
  }
  for (const m of execAll(text, BUDGET_RANGE_RE)) {
    addIfFree('budget', m[0].replace(/[\s,;:–—-]+$/, ''), m.index, m.index + m[0].length);
  }
  for (const m of execAll(text, BUDGET_ABSENCE_RE)) {
    addIfFree('budget', m[0].replace(/[\s,;:–—-]+$/, ''), m.index, m.index + m[0].length);
  }
  for (const m of execAll(text, BUDGET_CURRENCY_RE)) {
    addIfFree('budget', m[0].replace(/[\s,;:–—-]+$/, ''), m.index, m.index + m[0].length);
  }
  for (const m of findAllBudgetVague(text)) {
    addIfFree('budget', m.term, m.index, m.end);
  }
}

function extractAudience(text: string, add: (c: Candidate) => void) {
  for (const m of execAll(text, AUDIENCE_FOR_RE)) {
    add({ field: 'audience', quote: m[0], source: 'rules', startHint: m.index });
  }
  for (const m of execAll(text, AUDIENCE_PHRASE_RE)) {
    add({ field: 'audience', quote: m[0].replace(/[\s,;:–—-]+$/, ''), source: 'rules', startHint: m.index });
  }
  for (const m of execAll(text, GOAL_RE)) {
    add({ field: 'audience', quote: m[0].replace(/[\s,;:–—-]+$/, ''), source: 'rules', startHint: m.index });
  }
}

function extractSignoff(text: string, add: (c: Candidate) => void) {
  for (const m of execAll(text, SIGNOFF_RE)) {
    const raw = m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
    const quote = raw.replace(/[\s,;:–—-]+$/, '');
    if (quote.length >= 2) {
      const groupOffset = m[0].indexOf(raw);
      add({ field: 'signoff', quote, source: 'rules', startHint: m.index + Math.max(0, groupOffset) });
    }
  }
  for (const m of execAll(text, SIGNOFF_BEFORE_RE)) {
    const quote = m[1].trim();
    if (quote.length >= 2 && quote.length <= 120) {
      add({ field: 'signoff', quote, source: 'rules', startHint: m.index });
    }
  }
}

function extractRules(text: string): Candidate[] {
  const candidates: Candidate[] = [];
  const add = (c: Candidate) => {
    if (c.quote.length < 2 || c.quote.length > 320) return;
    candidates.push(c);
  };
  extractDeliverable(text, add);
  extractPages(text, add);
  extractFeatures(text, add);
  extractContent(text, add);
  extractStyle(text, add);
  extractDeadline(text, add);
  extractBudget(text, add);
  extractAudience(text, add);
  extractSignoff(text, add);
  return candidates;
}

/* ------------------------------------------------------------------ */
/* Flagged terms (for highlighting the original request)               */
/* ------------------------------------------------------------------ */

function buildFlaggedTerms(text: string): FlaggedTerm[] {
  const raw: FlaggedTerm[] = [];

  for (const m of findAllHedges(text, { estimates: true })) {
    raw.push({
      term: m.term,
      kind: 'hedge',
      start: m.index,
      end: m.end,
      note: 'Hedge word — turns a requirement into a maybe',
    });
  }
  for (const m of findStyleVague(text)) {
    raw.push({
      term: m.term,
      kind: 'vague',
      start: m.index,
      end: m.end,
      note: 'Vague design word — ask for a reference or specifics',
    });
  }
  for (const m of findAllUrgencyVague(text)) {
    raw.push({
      term: m.term,
      kind: 'date',
      start: m.index,
      end: m.end,
      note: 'No calendar date — confirm the exact day',
    });
  }
  for (const m of findAllBudgetVague(text)) {
    raw.push({
      term: m.term,
      kind: 'vague',
      start: m.index,
      end: m.end,
      note: 'Vague budget wording — no range given',
    });
  }
  for (const m of findAllScopeVague(text)) {
    raw.push({
      term: m.term,
      kind: 'vague',
      start: m.index,
      end: m.end,
      note: 'Vague quantity — confirm the exact count',
    });
  }
  for (const m of findAllGenericVague(text)) {
    raw.push({
      term: m.term,
      kind: 'vague',
      start: m.index,
      end: m.end,
      note: 'Vague wording — needs specifics',
    });
  }

  raw.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const kept: FlaggedTerm[] = [];
  for (const t of raw) {
    if (kept.some((k) => t.start < k.end && t.end > k.start)) continue;
    kept.push(t);
  }
  return kept;
}

/* ------------------------------------------------------------------ */
/* Values & questions                                                  */
/* ------------------------------------------------------------------ */

function buildFieldValue(field: FieldKey, confirmed: Evidence[]): string {
  const values: string[] = [];
  const seen = new Set<string>();
  for (const ev of confirmed) {
    const v = humaniseQuote(field, ev.quote).trim();
    if (!v || v === TO_BE_CONFIRMED) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    values.push(v);
  }
  if (values.length === 0) return TO_BE_CONFIRMED;

  switch (field) {
    case 'features':
    case 'deliverable':
    case 'content':
      return values.join(' + ');
    case 'style':
    case 'audience':
      return values.join(' · ');
    case 'signoff':
      return values.join('; ');
    case 'pages':
    case 'deadline':
    case 'budget':
      return values[0];
  }
}

function shortQuote(quote: string, max = 84): string {
  const q = cleanPhrase(quote);
  if (q.length <= max) return q;
  return `${q.slice(0, max - 1).trimEnd()}…`;
}

function tailoredQuestion(field: FieldKey, ev: Evidence): string {
  const q = shortQuote(ev.quote);
  switch (field) {
    case 'deliverable':
      return `You mentioned “${q}” — what exactly should be delivered, and is it definitely in scope?`;
    case 'pages':
      return `You mentioned “${q}” — exactly how many pages or screens do you need, and what should each one cover?`;
    case 'features':
      if (/^Negated\b/i.test(ev.reason)) {
        return `You wrote “${q}” in a negative sentence — should that be excluded from launch scope, or included?`;
      }
      return `You mentioned “${q}” — is that a must-have for launch, or optional?`;
    case 'content':
      return `You mentioned “${q}” — who will supply each asset (copy, photos, logo), and by when?`;
    case 'style':
      return `You described “${q}” — can you share 2–3 reference sites, or name specific colours, fonts and mood?`;
    case 'deadline':
      return `You wrote “${q}” — what exact calendar date do you need the project delivered or live by?`;
    case 'budget':
      return `You mentioned “${q}” — what exact budget range, in a currency, have you set aside?`;
    case 'signoff':
      return `You mentioned “${q}” — what exactly must work before you sign off?`;
    case 'audience': {
      if (/^for\s+/i.test(ev.quote.trim())) {
        const who = shortQuote(ev.quote.trim().replace(/^for\s+/i, ''));
        return `Can you confirm that the primary audience is ${who}, and what should the project help them do?`;
      }
      return `You mentioned “${q}” — who exactly is the primary audience, and what should the project help them do?`;
    }
  }
}

interface QuestionDraft {
  field: BriefField;
  score: number;
}

function questionDraftFor(
  field: FieldKey,
  state: FieldState,
  confirmed: Evidence[],
  unclear: Evidence[]
): QuestionDraft | null {
  const def = FIELD_BY_KEY[field];
  const base = {
    key: field,
    label: def.label,
    hint: def.hint,
    weight: def.weight,
    impact: def.impact,
  };

  if (state === 'missing') {
    return {
      field: {
        ...base,
        state,
        value: TO_BE_CONFIRMED,
        why: '',
        evidence: [],
        question: DEFAULT_QUESTIONS[field],
        defaultQuestion: DEFAULT_QUESTIONS[field],
        questionScore: def.weight + 4,
        questionPriority: 'low',
        questionRank: 0,
      },
      score: def.weight + 4,
    };
  }

  if (state === 'unclear') {
    const ev = unclear[0];
    if (!ev) return null;
    let score = def.weight + 6;
    if (field === 'deadline') score += 2; // an undated launch blocks every other decision
    if (field === 'deliverable') score += 2;
    return {
      field: {
        ...base,
        state,
        value: TO_BE_CONFIRMED,
        why: '',
        evidence: [],
        question: tailoredQuestion(field, ev),
        defaultQuestion: DEFAULT_QUESTIONS[field],
        questionScore: score,
        questionPriority: 'low',
        questionRank: 0,
      },
      score,
    };
  }

  // Confirmed field with leftover unclear mentions (for multi-value fields only).
  if (confirmed.length > 0 && unclear.length > 0 && MULTI_QUESTION_FIELDS.has(field)) {
    const ev = unclear[0];
    const score = Math.round(def.weight * 0.9) + 2;
    return {
      field: {
        ...base,
        state,
        value: TO_BE_CONFIRMED,
        why: '',
        evidence: [],
        question: tailoredQuestion(field, ev),
        defaultQuestion: DEFAULT_QUESTIONS[field],
        questionScore: score,
        questionPriority: 'low',
        questionRank: 0,
      },
      score,
    };
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Main analysis                                                       */
/* ------------------------------------------------------------------ */

export function analyzeRequest(originalText: string, opts: AnalyzeOptions = {}): AnalysisResult {
  const startedAt = opts.startedAt ?? Date.now();
  const text = originalText;
  const sentences = splitSentences(text);
  const candidates: Candidate[] = extractRules(text);

  // AI items: validate shape, then verify the quote exists in the source.
  // Anything the model sends beyond `field` + `quote` is discarded by Zod.
  const rawAi = opts.aiItems ?? [];
  const modelItems = rawAi.length;
  for (const raw of rawAi) {
    const parsed = AiItemSchema.safeParse(raw);
    if (!parsed.success) continue;
    candidates.push({
      field: parsed.data.field,
      quote: parsed.data.quote,
      source: 'ai',
    });
  }

  const evidenceByField = new Map<FieldKey, Evidence[]>();
  for (const key of FIELD_KEYS) evidenceByField.set(key, []);

  let verifiedQuotes = 0;
  let ruleEvidence = 0;

  for (const c of candidates) {
    const fromIndex = c.startHint != null ? Math.max(0, c.startHint - 1) : 0;
    const located = locateQuote(text, c.quote, fromIndex) ?? locateQuote(text, c.quote, 0);
    if (!located) continue;
    if (c.source === 'ai') {
      verifiedQuotes += 1;
    } else {
      ruleEvidence += 1;
    }

    const list = evidenceByField.get(c.field)!;
    // Skip overlapping/duplicate evidence for the same field.
    if (list.some((e) => located.start < e.end && located.end > e.start)) continue;

    const sentence = findSentence(sentences, located.start, located.end);
    if (!sentence) continue;

    const assessment = assessEvidence(c.field, located.quote, sentence.text, sentence.start, located.start);
    let reason = assessment.reason;
    if (
      c.field === 'budget' &&
      /\bbudget\b/i.test(located.quote) &&
      /\b(?:don['’]?t|do\s+not|doesn['’]?t|no|haven['’]?t|not\s+yet)\b/i.test(located.quote)
    ) {
      reason = 'No budget confirmed yet — ask for a range.';
    }
    const ev: Evidence = {
      id: `${c.field}:${located.start}:${located.end}`,
      field: c.field,
      state: assessment.state,
      quote: located.quote,
      sentence: sentence.text,
      start: located.start,
      end: located.end,
      reason,
      flags: assessment.flags,
      source: c.source,
      value: humaniseQuote(c.field, located.quote),
    };
    list.push(ev);
  }

  const droppedQuotes = Math.max(0, modelItems - verifiedQuotes);

  const fields: BriefField[] = [];
  const drafts: QuestionDraft[] = [];

  for (const def of FIELD_DEFS) {
    const evidence = (evidenceByField.get(def.key) ?? []).sort((a, b) => a.start - b.start);
    const confirmed = evidence.filter((e) => e.state === 'confirmed');
    const unclear = evidence.filter((e) => e.state === 'unclear');
    const state: FieldState = confirmed.length > 0 ? 'confirmed' : unclear.length > 0 ? 'unclear' : 'missing';
    const value = state === 'confirmed' ? buildFieldValue(def.key, confirmed) : TO_BE_CONFIRMED;

    let why: string;
    if (state === 'confirmed') {
      why = confirmed.length === 1 ? 'Backed by a verbatim quote from the request.' : `Backed by ${confirmed.length} verbatim quotes from the request.`;
      if (unclear.length > 0) {
        why += ` ${unclear.length} unclear ${unclear.length === 1 ? 'mention needs' : 'mentions need'} confirmation.`;
      }
    } else if (state === 'unclear') {
      why = unclear[0].reason;
      if (unclear.length > 1) why += ` (+${unclear.length - 1} more unclear mention${unclear.length > 2 ? 's' : ''})`;
    } else {
      why = 'Not mentioned in the request.';
    }

    const draft = questionDraftFor(def.key, state, confirmed, unclear);
    const field: BriefField = {
      key: def.key,
      label: def.label,
      hint: def.hint,
      weight: def.weight,
      impact: def.impact,
      state,
      value,
      why,
      evidence,
      question: draft?.field.question ?? '',
      defaultQuestion: DEFAULT_QUESTIONS[def.key],
      questionScore: draft?.score ?? 0,
      questionPriority: 'low',
      questionRank: 0,
    };
    fields.push(field);
    if (draft) drafts.push({ ...draft, field });
  }

  // Rank questions by impact (score desc, then base weight, then field order).
  const order = new Map(FIELD_DEFS.map((d, i) => [d.key, i]));
  drafts.sort(
    (a, b) =>
      b.score - a.score ||
      b.field.weight - a.field.weight ||
      (order.get(a.field.key) ?? 0) - (order.get(b.field.key) ?? 0)
  );
  const rankByKey = new Map<FieldKey, { rank: number; score: number; priority: QuestionPriority }>();
  drafts.forEach((d, i) => {
    rankByKey.set(d.field.key, {
      rank: i + 1,
      score: d.score,
      priority: priorityForScore(d.score),
    });
  });
  for (const field of fields) {
    const ranked = rankByKey.get(field.key);
    if (ranked) {
      field.questionRank = ranked.rank;
      field.questionScore = ranked.score;
      field.questionPriority = ranked.priority;
    }
  }

  const flaggedTerms = buildFlaggedTerms(text);
  const counts = {
    confirmed: fields.filter((f) => f.state === 'confirmed').length,
    unclear: fields.filter((f) => f.state === 'unclear').length,
    missing: fields.filter((f) => f.state === 'missing').length,
  };

  const engine: EngineMode = opts.engine ?? 'rules-only';
  return {
    version: 1,
    originalText: text,
    fields,
    flaggedTerms,
    counts,
    engine,
    model: engine === 'gemini+rules' ? opts.model ?? null : null,
    fallbackReason: opts.fallbackReason ?? null,
    stats: {
      modelItems,
      verifiedQuotes,
      droppedQuotes,
      ruleEvidence,
      tookMs: Math.max(0, Date.now() - startedAt),
    },
  };
}

/** Wrap a request so test labels can be compared using the same normalisation as the guard. */
export function normaliseQuoteForTest(quote: string): string {
  return normaliseForCompare(quote);
}

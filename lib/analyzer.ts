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
  /** Reference date for past-date checks. Defaults to the current time. */
  now?: Date | string | number;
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
  /\b(?:need|needs|want|wants|looking\s+for|build|create|design|develop|make|require|redesign|launch)\s+(?:us\s+|me\s+)?(?:(?:a|an|the|our|my)\s+)?(?:(?:modern|simple|premium|new|minimal(?:ist)?|professional|unique|custom|complete|full|fresh|small|online|e-?commerce|responsive|\d{1,3}\s*-?\s*page)\s+)*(site|shop|store)\b/gi;

// "Something like Zomato" names a reference, not a product type — Unclear deliverable.
const SOMETHING_LIKE_RE =
  /\bsomething\s+like\s+([A-Za-z][\w.&'-]*)(?!\s+(?:that|this)\b)/gi;

// Well-known product words that count as features even without a trigger verb
// ("Login is required", "No payment gateway", "shayad online payment bhi chahiye").
const STANDALONE_FEATURE_RE =
  /\b(?:online\s+payments?|payment\s+gateways?|UPI|sign[-\s]?up|log[-\s]?in|login|checkout|shopping\s+cart|contact\s+forms?|booking\s+forms?|enquiry\s+forms?|reservation\s+forms?|push\s+notifications?|live\s+chat|whatsapp\s+integration|newsletter|admin\s+panel|admin\s+dashboard|multi[-\s]?language|subscriptions?|coupons?|loyalty\s+program(?:me)?|snow\s+effects?)\b/gi;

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
  /\b(?:modern|simple|premium|clean|minimal(?:ist)?|professional|elegant|sleek|beautiful|nice|pretty|attractive|engaging|user[- ]friendly|intuitive|seamless|stunning|classy|luxur(?:y|ious)|high[- ]end|cutting[- ]edge|innovative|creative|fresh|vibrant|playful|bold|corporate|cool|polished|slick|gorgeous|amazing|world[- ]class|state[- ]of[- ]the[- ]art|eye[- ]catching|appealing|upscale|rustic|artisanal|memorable|timeless|sophisticated|funky|trendy|aesthetic|awesome|great|good|like\s+\w|colou?rs?|red|orange|yellow|green|blue|purple|violet|pink|white|black|gray|grey|brown|beige|gold|silver|teal|cyan|magenta|navy|maroon|coral|cream|lavender|indigo|turquoise)\b/i;

const STYLE_WORD = '(?:modern|clean|simple|minimal(?:ist)?|professional|elegant|sleek|beautiful|nice|playful|bold|vibrant|premium|luxur(?:y|ious)|funky|trendy|rustic|corporate|cool|fresh|calm|warm|dark|bright|minimalistic)';

const DATE_PREFIX = '(?:(?:by|before|until|no\\s+later\\s+than|due(?:\\s+on)?|on|for)\\s+)?';

const DATE_RE = new RegExp(
  `\\b${DATE_PREFIX}(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})(?:\\s+\\d{2,4})?|(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2})\\b`,
  'gi'
);

/** A calendar date only counts as deadline evidence when the wording names a deadline. */
const DEADLINE_CUE_RE =
  /\b(?:by|before|deadline|due|launch(?:es|ed|ing)?|live|go[-\s]?live|deliver(?:y|s|ed|ing)?|ready|need(?:s|ed)?\s+it)\b/i;

/** A budget only becomes Confirmed when the wording names a budget, payment or cost. */
const BUDGET_CUE_RE =
  /\b(?:budget|pay|pays|paying|paid|spend|spending|spent|cost|costs|costing|quote|quoted|fee|fees|afford(?:s|ed|ing)?)\b/i;

/** Product / unit prices are never budget evidence ("500 rupees products", "₹200 each"). */
const PRODUCT_PRICE_AFTER_RE =
  /^\s*(?:each|apiece|per\s+(?:item|product|unit|piece|person|head|kg|g|pack|box|bottle|cup|meal|ticket|seat|room|night)\b)/i;
const PRODUCT_NOUN_AFTER_RE =
  /^\s+(?!(?:for|of|to|on|in|with|by|and|or|per|from|a|an|the)\b)(?:\w+\s+){0,2}?(?:products?|items?|pieces?|units?|goods?|t-?shirts?|mugs?|cups?|boxes?|bottles?|packages?|plans?|subscriptions?|tickets?|meals?|dishes?|rooms?|nights?|books?|copies|followers?)\b/i;
/** Same product-price check for a quote that already contains the noun ("500 rupees products"). */
const PRODUCT_PRICE_QUOTE_RE =
  /\b(?:each|apiece|per\s+(?:item|product|unit|piece|person|head|kg|g|pack|box|bottle|cup|meal|ticket|seat|room|night))\b|\d[\d,.]*\s*(?:rupees?|rs\.?|inr|dollars?|euros?|pounds?|bucks?)?\s*(?:products?|items?|pieces?|units?|goods?|t-?shirts?|mugs?|cups?|boxes?|bottles?|packages?|plans?|subscriptions?|tickets?|meals?|dishes?|rooms?|nights?|books?|copies|followers?)\b/i;

/** Any money expression — used to keep money out of Features. */
const MONEY_IN_TEXT_RE =
  /(?:₹|Rs\.?|\$|€|£)\s?\d|\b(?:INR|USD|EUR|GBP|AUD|CAD)\s?\d|\b\d[\d,]*(?:\.\d+)?\s?(?:k|m|thousand|million|lakhs?|lacs?|hazaar)\b|\b\d[\d,]*(?:\.\d+)?\s*(?:rupees?|dollars?|euros?|pounds?|bucks?)\b/i;

const NUM = '\\d[\\d,]*(?:\\.\\d+)?(?:\\s?(?:k|m|thousand|million|lakhs?|lacs?|hazaar))?';
/** Amount written with a currency token: ₹40,000, Rs 25,000, Rs. 25,000, INR 2 lakh, 500 rupees. */
const CURRENCY_AMOUNT = `(?:[$€£₹]|Rs\\.?)\\s?${NUM}|\\b(?:USD|EUR|GBP|INR|AUD|CAD)\\s?${NUM}|\\b${NUM}\\s?(?:USD|EUR|GBP|INR|AUD|CAD|dollars?|pounds?|euros?|rupees?|rs\\.?)\\b`;
/** Bare Indian-style scale amounts: 40k, 2 lakh, 15 hazaar — money only next to a budget cue. */
const BARE_AMOUNT = `\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k|thousand|lakhs?|lacs?|hazaar)\\b`;
const AMOUNT = `(?:${CURRENCY_AMOUNT}|${BARE_AMOUNT})`;
const RANGE = `${AMOUNT}(?:\\s*(?:-|–|—|\\bto\\b|\\band\\b)\\s*${AMOUNT})?`;
const BUDGET_EXPLICIT_RE = new RegExp(
  `\\b(?:budget|price|spend|pay|paying|quote|fee)(?:\\s+range)?(?:\\s*(?:is|are|of|:))?\\s*(?:around|about|roughly|approximately|approx\\.?|lagbhag|lag\\s+bhag)?\\s*(?:a\\s+)?(?:between\\s+)?${RANGE}`,
  'gi'
);
const BUDGET_PLAIN_AMOUNT_RE =
  /\b(?:budget|price|spend|pay|paying|quote|fee)(?:\s+range)?\s*(?:is|are|of|:)?\s*(?:₹|Rs\.?|\$|€|£)?\s*(\d[\d,]*(?:\.\d+)?)\b/gi;
const BUDGET_RANGE_RE = new RegExp(
  `(?<![\\w])(?:between\\s+)?${AMOUNT}\\s*(?:-|–|—|\\bto\\b|\\band\\b)\\s*${AMOUNT}(?![\\w])`,
  'gi'
);
const BUDGET_CURRENCY_RE = new RegExp(`(?<![\\w])${AMOUNT}`, 'gi');
const BUDGET_ABSENCE_RE =
  /\b(?:(?:we|i|client)\s+)?(?:don['’]?t|do\s+not|doesn['’]?t|does\s+not|haven['’]?t|have\s+not|have\s+no|has\s+no|no)\s+(?:have\s+)?(?:a\s+|any\s+|set\s+|fixed\s+|defined\s+)?budget(?:\s+range)?(?:\s+yet)?\b/gi;
const BUDGET_UNDECIDED_RE =
  /\b(?:budget|price|quote)\b[^.;!?\n]{0,40}?\b(?:not\s+(?:decided|finali[sz]ed|fixed|set|confirmed|sure)|undecided|tbd|to\s+be\s+(?:decided|confirmed)|yet\s+to\s+(?:be\s+)?(?:decided|confirmed)|pending)\b/gi;
const BUDGET_RAISE_RE = new RegExp(
  `\\b(?:(?:actually|but|or)\\s+)?(?:(?:we|i)\\s+can\\s+|can\\s+)?(?:go\\s+)?up\\s+to\\s+(?:a\\s+)?${AMOUNT}|\\b(?:(?:actually|but|or)\\s+)?max(?:imum)?(?:\\s+of)?\\s+${AMOUNT}|\\bat\\s+most\\s+${AMOUNT}`,
  'gi'
);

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
/* Dates, money and cue checks (apply to rules AND AI quotes)         */
/* ------------------------------------------------------------------ */

interface ParsedDateParts {
  y: number;
  m: number;
  d: number;
  key: string;
}

const MONTH_NUMBER: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function monthNumber(token: string): number {
  return MONTH_NUMBER[token.slice(0, 3).toLowerCase()] ?? 0;
}

function normaliseYear(raw: string): number {
  const n = Number(raw);
  if (raw.length <= 2) return n < 50 ? 2000 + n : 1900 + n;
  return n;
}

function makeParsedDate(y: number, m: number, d: number): ParsedDateParts | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return { y, m, d, key };
}

function parseCalendarDates(text: string): ParsedDateParts[] {
  const out: ParsedDateParts[] = [];
  const re = new RegExp(
    '\\b(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(' +
      MONTHS +
      ')\\s+(\\d{2,4})|(' +
      MONTHS +
      ')\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{2,4})|(\\d{1,2})[/-](\\d{1,2})[/-](\\d{2,4})|(\\d{4})-(\\d{2})-(\\d{2}))\\b',
    'gi'
  );
  for (const m of execAll(text, re)) {
    let parsed: ParsedDateParts | null = null;
    if (m[1]) parsed = makeParsedDate(normaliseYear(m[3]), monthNumber(m[2]), Number(m[1]));
    else if (m[4]) parsed = makeParsedDate(normaliseYear(m[6]), monthNumber(m[4]), Number(m[5]));
    else if (m[7]) parsed = makeParsedDate(normaliseYear(m[9]), Number(m[8]), Number(m[7]));
    else if (m[10]) parsed = makeParsedDate(Number(m[10]), Number(m[11]), Number(m[12]));
    if (parsed && !out.some((p) => p.key === parsed!.key)) out.push(parsed);
  }
  return out;
}

/** Stable keys used to compare deadline dates across separately analyzed sources. */
export function calendarDateKeys(text: string): string[] {
  return parseCalendarDates(text).map((date) => date.key);
}

function resolveNow(now?: Date | string | number): Date {
  if (now == null) return new Date();
  const parsed = now instanceof Date ? now : new Date(now);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function isPastDate(date: ParsedDateParts, now: Date): boolean {
  return Date.UTC(date.y, date.m - 1, date.d) < Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

interface MoneyValue {
  value: number;
  currency: string;
  start: number;
  end: number;
}

const CURRENCY_CODE_PATTERNS: [RegExp, string][] = [
  [/₹|rs\.?|inr|rupees?/i, 'INR'],
  [/\$|usd|dollars?|bucks?/i, 'USD'],
  [/€|eur|euros?/i, 'EUR'],
  [/£|gbp|pounds?/i, 'GBP'],
];

function currencyCode(raw: string): string {
  for (const [re, code] of CURRENCY_CODE_PATTERNS) {
    if (re.test(raw)) return code;
  }
  return 'UNKNOWN';
}

const SCALE_FACTORS: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  lakh: 1e5,
  lakhs: 1e5,
  lac: 1e5,
  lacs: 1e5,
  hazaar: 1e5,
  m: 1e6,
  million: 1e6,
};

function toAmount(numRaw: string, scaleRaw?: string): number {
  const n = Number(numRaw.replace(/,/g, ''));
  const mult = scaleRaw ? SCALE_FACTORS[scaleRaw.toLowerCase()] ?? 1 : 1;
  return n * mult;
}

const MONEY_PARSE_RE = new RegExp(
  '(?:₹|Rs\\.?|\\$|€|£|\\b(?:INR|USD|EUR|GBP|AUD|CAD))\\s?(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s?(k|m|thousand|million|lakhs?|lacs?|hazaar))?' +
    '|\\b(\\d[\\d,]*(?:\\.\\d+)?)\\s?(k|m|thousand|million|lakhs?|lacs?)?\\s?(?:rupees?|dollars?|euros?|pounds?|bucks?|inr|usd|eur|gbp|aud|cad)\\b' +
    '|\\b(\\d[\\d,]*(?:\\.\\d+)?)\\s?(k|m|thousand|million|lakhs?|lacs?|hazaar)\\b',
  'gi'
);

/** True when the text carries a currency symbol, code or word (not a bare "40k"). */
function hasCurrencyToken(text: string): boolean {
  return /(?:₹|Rs\.?|[$€£]|\b(?:INR|USD|EUR|GBP|AUD|CAD|rupees?|dollars?|euros?|pounds?|bucks?)\b)/i.test(text);
}

function parseMoneyValues(text: string): MoneyValue[] {
  const out: MoneyValue[] = [];
  for (const m of execAll(text, MONEY_PARSE_RE)) {
    const numRaw = m[1] ?? m[3] ?? m[5];
    const scaleRaw = m[2] ?? m[4] ?? m[6];
    if (!numRaw) continue;
    out.push({
      value: toAmount(numRaw, scaleRaw),
      currency: currencyCode(m[0]),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return out;
}

/** Keys describe distinct budget values; a range collapses into a single key. */
export function budgetKeysFromText(text: string): string[] {
  const keys: string[] = [];
  const rangeSpans: { start: number; end: number }[] = [];
  for (const m of execAll(text, BUDGET_RANGE_RE)) {
    const start = m.index;
    const end = start + m[0].length;
    rangeSpans.push({ start, end });
    const vals = parseMoneyValues(m[0]);
    if (vals.length >= 2) {
      const a = vals[0];
      const b = vals[vals.length - 1];
      const lo = Math.min(a.value, b.value);
      const hi = Math.max(a.value, b.value);
      keys.push(`range:${a.currency}:${lo}-${hi}`);
    }
  }
  for (const v of parseMoneyValues(text)) {
    if (rangeSpans.some((s) => v.start >= s.start && v.end <= s.end)) continue;
    keys.push(`amount:${v.currency}:${v.value}`);
  }
  return Array.from(new Set(keys));
}

function looksLikeProductPrice(text: string, start: number, end: number): boolean {
  const after = text.slice(end, end + 48);
  const before = text.slice(Math.max(0, start - 80), start);
  const productCost = /\b(?:our|the|these|those)?\s*products?\s+(?:cost|costs|are priced at)\s*$/i.test(before);
  const historicalSiteCost =
    /\b(?:our|the)\s+(?:last|previous|prior|old)\s+(?:website|web\s+site|site|project)\s+cost(?:\s+us)?\s*$/i.test(before);
  return (
    PRODUCT_PRICE_AFTER_RE.test(after) ||
    PRODUCT_NOUN_AFTER_RE.test(after) ||
    PRODUCT_PRICE_QUOTE_RE.test(text.slice(start, end)) ||
    productCost ||
    historicalSiteCost
  );
}

function hasDeadlineCue(quote: string, sentence: string): boolean {
  return (
    DEADLINE_CUE_RE.test(quote) ||
    DEADLINE_CUE_RE.test(sentence) ||
    findAllUrgencyVague(quote).length > 0 ||
    findAllUrgencyVague(sentence).length > 0
  );
}

function hasBudgetCue(quote: string, sentence: string): boolean {
  return BUDGET_CUE_RE.test(quote) || BUDGET_CUE_RE.test(sentence);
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
  // "something like Zomato" is a reference, not a product type — evidence stays Unclear via hedge.
  for (const m of execAll(text, SOMETHING_LIKE_RE)) {
    const quote = m[0].replace(/\s+/g, ' ').replace(/[\s,;:–—-]+$/, '');
    add({ field: 'deliverable', quote, source: 'rules', startHint: m.index });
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
  if (MONEY_IN_TEXT_RE.test(raw)) return false;
  const cleaned = cleanFeaturePiece(raw);
  if (MONEY_IN_TEXT_RE.test(cleaned)) return false;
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
  // Stand-alone product words with no trigger verb: "Login is required", "No payment gateway".
  // Overlapping trigger pieces win because they were added first.
  for (const m of execAll(text, STANDALONE_FEATURE_RE)) {
    add({ field: 'features', quote: m[0], source: 'rules', startHint: m.index });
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
  // "Make the website pink and white" / "Use a blue and gold theme".
  const colorDirectionRe =
    /\b(?:make|keep|use|design)\s+(?:the\s+)?(?:website|site|design|theme|brand(?:ing)?)\s+([^.;!?\n]+)/gi;
  for (const m of execAll(text, colorDirectionRe)) {
    const tail = m[1].trim().replace(/[\s,;:–—-]+$/, '');
    if (tail && tail.length <= 70 && STYLE_HINT_RE.test(tail)) {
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
  const sentences = splitSentences(text);
  const addIfFree = (field: FieldKey, quote: string, start: number, end: number) => {
    if (spans.some((s) => start < s.end && end > s.start)) return;
    spans.push({ start, end });
    add({ field, quote, source: 'rules', startHint: start });
  };
  // A bare scale amount ("40k", "2 lakh", "15 hazaar") is money only next to a budget cue.
  const bareAllowed = (quote: string, start: number, end: number): boolean => {
    if (hasCurrencyToken(quote)) return true;
    const sentence = findSentence(sentences, start, end);
    return !!sentence && BUDGET_CUE_RE.test(sentence.text);
  };

  for (const m of execAll(text, BUDGET_EXPLICIT_RE)) {
    addIfFree('budget', m[0].replace(/[\s,;:–—-]+$/, ''), m.index, m.index + m[0].length);
  }
  for (const m of execAll(text, BUDGET_PLAIN_AMOUNT_RE)) {
    const quote = m[0].replace(/[\s,;:–—-]+$/, '');
    addIfFree('budget', quote, m.index, m.index + quote.length);
  }
  for (const m of execAll(text, BUDGET_RAISE_RE)) {
    const end = m.index + m[0].length;
    if (!bareAllowed(m[0], m.index, end)) continue;
    addIfFree('budget', m[0].replace(/[\s,;:–—-]+$/, ''), m.index, end);
  }
  for (const m of execAll(text, BUDGET_RANGE_RE)) {
    const end = m.index + m[0].length;
    if (!bareAllowed(m[0], m.index, end)) continue;
    addIfFree('budget', m[0].replace(/[\s,;:–—-]+$/, ''), m.index, end);
  }
  for (const m of execAll(text, BUDGET_ABSENCE_RE)) {
    addIfFree('budget', m[0].replace(/[\s,;:–—-]+$/, ''), m.index, m.index + m[0].length);
  }
  for (const m of execAll(text, BUDGET_UNDECIDED_RE)) {
    addIfFree('budget', m[0].replace(/[\s,;:–—-]+$/, ''), m.index, m.index + m[0].length);
  }
  for (const m of execAll(text, BUDGET_CURRENCY_RE)) {
    const end = m.index + m[0].length;
    if (looksLikeProductPrice(text, m.index, end)) continue;
    if (!bareAllowed(m[0], m.index, end)) continue;
    addIfFree('budget', m[0].replace(/[\s,;:–—-]+$/, ''), m.index, end);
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

function tailoredQuestion(field: FieldKey, ev: Evidence, conflictQuotes?: string[]): string {
  if (conflictQuotes && conflictQuotes.length > 0) {
    const quoted = conflictQuotes.slice(0, 3).map((item) => `“${shortQuote(item)}”`).join(' and ');
    if (field === 'deadline') {
      return `You mentioned two different deadlines: ${quoted} — which exact calendar date do you need the project delivered or live by?`;
    }
    if (field === 'budget') {
      return `You mentioned two different budgets: ${quoted} — which budget range is correct?`;
    }
  }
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
      if (/past/i.test(ev.reason)) {
        return `You wrote “${q}” — that date has already passed. What exact calendar date do you need the project delivered or live by?`;
      }
      return `You wrote “${q}” — what exact calendar date do you need the project delivered or live by?`;
    case 'budget':
      if (/budget cue/i.test(ev.reason)) {
        return `You mentioned “${q}” — is that your budget for this project? If so, what exact range have you set aside?`;
      }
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
  unclear: Evidence[],
  conflictQuotes?: string[]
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
        question: tailoredQuestion(field, ev, conflictQuotes),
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

/**
 * Two different calendar dates in one message make the Deadline Unclear.
 * Returns the conflicting quotes (in text order) for the question, or null.
 */
function markDeadlineConflicts(list: Evidence[]): string[] | null {
  const dated = list
    .filter((ev) => parseCalendarDates(ev.quote).length > 0)
    .slice()
    .sort((a, b) => a.start - b.start);
  const dateKeys = new Set<string>();
  for (const ev of dated) {
    for (const d of parseCalendarDates(ev.quote)) dateKeys.add(d.key);
  }
  if (dateKeys.size < 2) return null;
  for (const ev of dated) {
    ev.state = 'unclear';
    ev.reason = 'Two different deadlines mentioned — confirm which date applies.';
    if (!ev.flags.includes('multiple deadlines')) ev.flags.push('multiple deadlines');
  }
  return Array.from(new Set(dated.map((ev) => ev.quote)));
}

/**
 * Two different budget values in one message make the Budget Unclear.
 * A range ("between $2,000 and $3,000") counts as ONE value.
 */
function markBudgetConflicts(list: Evidence[]): string[] | null {
  const keys = new Set<string>();
  for (const ev of list) {
    for (const k of budgetKeysFromText(ev.quote)) keys.add(k);
  }
  if (keys.size < 2) return null;
  const withMoney = list
    .filter((ev) => budgetKeysFromText(ev.quote).length > 0)
    .slice()
    .sort((a, b) => a.start - b.start);
  for (const ev of list) {
    ev.state = 'unclear';
    ev.reason = 'Two different budgets mentioned — confirm which range applies.';
    if (!ev.flags.includes('multiple budgets')) ev.flags.push('multiple budgets');
  }
  return Array.from(new Set(withMoney.map((ev) => ev.quote)));
}

/* ------------------------------------------------------------------ */
/* Main analysis                                                       */
/* ------------------------------------------------------------------ */

export function analyzeRequest(originalText: string, opts: AnalyzeOptions = {}): AnalysisResult {
  const startedAt = opts.startedAt ?? Date.now();
  const now = resolveNow(opts.now);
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

    const sentence = findSentence(sentences, located.start, located.end);
    if (!sentence) continue;

    // Evidence rules applied to EVERY quote, whether rules or AI proposed it.
    // 1. Money is never filed under Features.
    if (c.field === 'features' && MONEY_IN_TEXT_RE.test(located.quote)) continue;
    // 2. A deadline needs a deadline cue in its wording; a plain calendar date is not a deadline.
    if (c.field === 'deadline' && !hasDeadlineCue(located.quote, sentence.text)) continue;
    // 3. Product / unit prices are not budget evidence.
    if (
      c.field === 'budget' &&
      looksLikeProductPrice(text, located.start, located.end)
    ) {
      continue;
    }
    // 3b. A bare scale amount ("10k", "40k", "2 lakh") is money only next to a budget cue.
    if (
      c.field === 'budget' &&
      /\d/.test(located.quote) &&
      !hasCurrencyToken(located.quote) &&
      !hasBudgetCue(located.quote, sentence.text)
    ) {
      continue;
    }

    if (c.source === 'ai') {
      verifiedQuotes += 1;
    } else {
      ruleEvidence += 1;
    }

    const list = evidenceByField.get(c.field)!;
    // Skip overlapping/duplicate evidence for the same field.
    if (list.some((e) => located.start < e.end && located.end > e.start)) continue;

    const assessment = assessEvidence(c.field, located.quote, sentence.text, sentence.start, located.start);
    let state: Evidence['state'] = assessment.state;
    let reason = assessment.reason;
    const flags = [...assessment.flags];

    if (c.field === 'deadline') {
      const dates = parseCalendarDates(located.quote);
      if (dates.length === 0) {
        // Deadline wording with no calendar date can never be Confirmed.
        if (state === 'confirmed') {
          state = 'unclear';
          reason = 'No calendar date — confirm the exact day.';
        }
      } else if (dates.some((d) => isPastDate(d, now))) {
        state = 'unclear';
        reason = 'Date is in the past — confirm the new date.';
        if (!flags.includes('past date')) flags.push('past date');
      }
    }

    if (c.field === 'budget') {
      // 4. Amount with no budget cue is Unclear, never Confirmed.
      if (state === 'confirmed' && !hasBudgetCue(located.quote, sentence.text)) {
        state = 'unclear';
        reason = 'Amount mentioned without a budget cue — confirm whether this is the budget.';
        if (!flags.includes('no budget cue')) flags.push('no budget cue');
      }
      if (
        state === 'confirmed' &&
        !hasCurrencyToken(located.quote) &&
        /\b\d[\d,]*(?:\.\d+)?\b/.test(located.quote) &&
        !/\b(?:k|m|thousand|million|lakhs?|lacs?|hazaar)\b/i.test(located.quote)
      ) {
        state = 'unclear';
        reason = 'Budget amount has no currency — confirm which currency applies.';
        if (!flags.includes('no currency')) flags.push('no currency');
      }
      if (
        /\bbudget\b/i.test(located.quote) &&
        /\b(?:don['’]?t|do\s+not|doesn['’]?t|no|haven['’]?t|not\s+yet|not\s+decided|undecided|tbd|pending)\b/i.test(
          located.quote
        )
      ) {
        reason = 'No budget confirmed yet — ask for a range.';
      }
    }

    const ev: Evidence = {
      id: `${c.field}:${located.start}:${located.end}`,
      field: c.field,
      state,
      quote: located.quote,
      sentence: sentence.text,
      start: located.start,
      end: located.end,
      reason,
      flags,
      source: c.source,
      value: humaniseQuote(c.field, located.quote),
    };
    list.push(ev);
  }

  // 5. Two different deadlines / budgets in one message → Unclear, both quotes kept.
  const conflictQuotes = new Map<FieldKey, string[]>();
  const deadlineConflict = markDeadlineConflicts(evidenceByField.get('deadline') ?? []);
  if (deadlineConflict) conflictQuotes.set('deadline', deadlineConflict);
  const budgetConflict = markBudgetConflicts(evidenceByField.get('budget') ?? []);
  if (budgetConflict) conflictQuotes.set('budget', budgetConflict);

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

    const draft = questionDraftFor(def.key, state, confirmed, unclear, conflictQuotes.get(def.key));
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

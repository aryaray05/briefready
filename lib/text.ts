export interface Span {
  start: number;
  end: number;
}

export interface SentenceSpan extends Span {
  text: string;
}

export interface LocatedQuote extends Span {
  quote: string;
  /** true when matched after normalising smart quotes / whitespace / case */
  normalised: boolean;
}

export function splitSentences(input: string): SentenceSpan[] {
  const spans: SentenceSpan[] = [];
  const n = input.length;
  let segStart = 0;
  let i = 0;

  const pushSpan = (a: number, b: number) => {
    let s = a;
    let e = b;
    while (s < e && /\s/.test(input[s])) s++;
    while (e > s && /\s/.test(input[e - 1])) e--;
    if (e > s) spans.push({ start: s, end: e, text: input.slice(s, e) });
  };

  while (i < n) {
    const ch = input[i];
    if (ch === '\n' || ch === '\r') {
      pushSpan(segStart, i);
      i++;
      if (ch === '\r' && input[i] === '\n') i++;
      segStart = i;
      continue;
    }
    if (ch === '.' || ch === '!' || ch === '?') {
      // Don't split decimals like 2.5 or 3,000.50
      if (ch === '.' && i > 0 && i + 1 < n && /\d/.test(input[i - 1]) && /\d/.test(input[i + 1])) {
        i++;
        continue;
      }
      // "Rs." is a currency abbreviation, not the end of a sentence ("Budget is Rs. 25,000").
      if (ch === '.' && /^Rs$/i.test(input.slice(Math.max(0, i - 2), i))) {
        i++;
        continue;
      }
      let j = i + 1;
      while (j < n && /["'”’)\]]/.test(input[j])) j++;
      let k = j;
      while (k < n && (input[k] === ' ' || input[k] === '\t')) k++;
      const next = input[k];
      const boundary =
        k >= n || next === '\n' || next === '\r' || /[A-Z0-9“"'(]/.test(next);
      if (boundary) {
        pushSpan(segStart, j);
        segStart = k;
        i = k;
        continue;
      }
    }
    i++;
  }
  pushSpan(segStart, n);
  if (spans.length === 0 && input.trim()) {
    const s = input.search(/\S/);
    let e = input.length;
    while (e > s && /\s/.test(input[e - 1])) e--;
    spans.push({ start: s, end: e, text: input.slice(s, e) });
  }
  return spans;
}

export function findSentence(
  sentences: SentenceSpan[],
  start: number,
  end: number
): SentenceSpan | null {
  let best: SentenceSpan | null = null;
  let bestOverlap = -1;
  for (const s of sentences) {
    const overlap = Math.min(end, s.end) - Math.max(start, s.start);
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      best = s;
    }
  }
  return bestOverlap > 0 ? best : null;
}

export interface ClauseSpan extends Span {
  text: string;
}

/** Split a sentence around commas, semicolons, dashes and contrast words. */
export function splitClauses(sentence: string): ClauseSpan[] {
  const cuts: Span[] = [];
  const re = /;|[—–]|,\s+|\s+\b(?:but|however|though|although|while)\b\s+/gi;
  for (const m of sentence.matchAll(re)) {
    cuts.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  const clauses: ClauseSpan[] = [];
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
  return clauses;
}

export function clauseAround(
  sentence: string,
  localStart: number,
  localEnd: number
): ClauseSpan {
  const clauses = splitClauses(sentence);
  const containing = clauses.find((c) => localStart >= c.start && localEnd <= c.end);
  if (containing) return containing;
  return { start: 0, end: sentence.length, text: sentence };
}

function normaliseChar(ch: string): string {
  if (ch === '“' || ch === '”' || ch === '„' || ch === '‟' || ch === '«' || ch === '»') return '"';
  if (ch === '‘' || ch === '’' || ch === '‚' || ch === '‛' || ch === '′') return "'";
  if (ch === '–' || ch === '—' || ch === '−') return '-';
  if (ch === '\u00a0' || ch === '\u2009' || ch === '\u202f') return ' ';
  return ch.toLowerCase();
}

function normaliseWithMap(text: string): { norm: string; map: number[] } {
  let norm = '';
  const map: number[] = [];
  let lastWasSpace = false;
  for (let i = 0; i < text.length; i++) {
    const raw = normaliseChar(text[i]);
    if (/\s/.test(raw)) {
      if (!lastWasSpace && norm.length > 0) {
        norm += ' ';
        map.push(i);
      }
      lastWasSpace = true;
      continue;
    }
    lastWasSpace = false;
    norm += raw;
    map.push(i);
  }
  while (norm.endsWith(' ')) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

export function normaliseKey(text: string): string {
  const { norm } = normaliseWithMap(text);
  return norm.replace(/^["'\s]+|["'\s.,;:!?]+$/g, '');
}

export function normaliseForCompare(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanQuoteInput(quote: string): string {
  let q = quote.trim();
  // strip a single pair of wrapping quotation marks if the model wrapped the quote
  if (
    q.length > 2 &&
    ((q.startsWith('"') && q.endsWith('"')) ||
      (q.startsWith('“') && q.endsWith('”')) ||
      (q.startsWith("'") && q.endsWith("'")))
  ) {
    q = q.slice(1, -1).trim();
  }
  return q;
}

/**
 * Evidence Guard primitive: find the quote in the original request.
 * Exact match is tried first, then a case/typographic/whitespace normalised match.
 * Returns the ORIGINAL slice so the UI can highlight the exact source text.
 */
export function locateQuote(
  text: string,
  rawQuote: string,
  fromIndex = 0
): LocatedQuote | null {
  const quote = cleanQuoteInput(rawQuote);
  if (quote.length < 2) return null;

  const tryExact = (q: string): LocatedQuote | null => {
    const idx = text.indexOf(q, Math.max(0, fromIndex));
    if (idx === -1) return null;
    return {
      start: idx,
      end: idx + q.length,
      quote: text.slice(idx, idx + q.length),
      normalised: false,
    };
  };

  const exact = tryExact(quote);
  if (exact) return exact;

  const stripped = quote.replace(/[.,;:!?]+$/g, '').trim();
  if (stripped && stripped !== quote) {
    const e2 = tryExact(stripped);
    if (e2) return { ...e2, normalised: true };
  }

  const target = stripped || quote;
  const { norm, map } = normaliseWithMap(text);
  const nq = normaliseWithMap(target).norm;
  if (nq.length < 2) return null;
  let idx = norm.indexOf(nq);
  // Skip normalized matches that begin before the requested start hint.
  while (idx !== -1 && fromIndex > 0 && map[idx] != null && map[idx] < fromIndex) {
    idx = norm.indexOf(nq, idx + 1);
  }
  if (idx === -1) return null;

  // Ensure the match starts and ends on word boundaries to avoid matching mid-word.
  const before = idx > 0 ? norm[idx - 1] : ' ';
  const after = idx + nq.length < norm.length ? norm[idx + nq.length] : ' ';
  const first = nq[0];
  const last = nq[nq.length - 1];
  if (/[a-z0-9]/.test(first) && /[a-z0-9]/.test(before)) return null;
  if (/[a-z0-9]/.test(last) && /[a-z0-9]/.test(after)) return null;

  const start = map[idx];
  const end = map[idx + nq.length - 1] + 1;
  if (start == null || end == null || end <= start) return null;
  return {
    start,
    end,
    quote: text.slice(start, end),
    normalised: true,
  };
}

export function cleanPhrase(input: string): string {
  return input
    .replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.,;:!?]+$/g, '')
    .trim();
}

export function capFirst(input: string): string {
  const s = input.trim();
  if (!s) return s;
  return s[0].toUpperCase() + s.slice(1);
}

export function stripArticle(input: string): string {
  return input.replace(/^(?:a|an|the)\s+/i, '').trim();
}

/** Remove trailing hedge words from a quoted feature for use in a question. */
export function displayPhrase(quote: string): string {
  return cleanPhrase(quote)
    .replace(/\s+(?:maybe|perhaps|possibly|might|might be|as well|too)$/i, '')
    .replace(/^(?:maybe|perhaps|possibly|might need|might want|maybe we need)\s+/i, '')
    .trim();
}

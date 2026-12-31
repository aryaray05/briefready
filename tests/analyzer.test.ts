import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { analyzeRequest, type RawAiItem } from '../lib/analyzer';
import { FIELD_KEYS, type AnalysisResult, type FieldKey } from '../lib/types';
import { LABELLED_REQUESTS } from './labelled-requests';

/**
 * Independent oracle for the Evidence Guard test.
 * Deliberately does NOT import the production pattern lists: it re-states the
 * kinds of wording that must never be shown as Confirmed.
 */
const HEDGE_OR_VAGUE_ORACLE =
  /\b(?:maybe|might|perhaps|possibly|probably|could|thinking\s+about|considering|not\s+sure|unsure|tbd|to\s+be\s+decided|around|about|roughly|approximately|approx\.?|soon|asap|urgent(?:ly)?|within\s+\d+\s+(?:days?|weeks?|months?)|next\s+(?:week|month|year)|in\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)|modern|simple|premium|clean|minimal(?:ist)?|professional|elegant|sleek|beautiful|nice|pretty|attractive|engaging|user[- ]friendly|intuitive|seamless|stunning|classy|luxur(?:y|ious)|vibrant|playful|bold|creative|innovative|cheap|affordable|reasonable|flexible|not\s+too\s+expensive|budget[- ]friendly)\b/i;

/** Date rules are pinned to 31 December 2026 so past/future checks are deterministic. */
const TEST_NOW = '2026-12-31T12:00:00Z';

const CALENDAR_DATE_ORACLE =
  /\b(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/i;

const CURRENCY_AMOUNT_ORACLE = /(?:[$€£₹]\s?\d|\b\d[\d,]*(?:\.\d+)?\s?(?:usd|eur|gbp|inr|dollars?|pounds?|euros?|rupees?)\b)/i;

function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface GuardViolation {
  requestId: string;
  field: FieldKey;
  quote: string;
  rule: string;
}

function auditEvidenceGuard(res: AnalysisResult, requestId: string, forbidden: string[]): GuardViolation[] {
  const violations: GuardViolation[] = [];
  const text = res.originalText;

  for (const field of res.fields) {
    for (const ev of field.evidence) {
      // 1. Verbatim source span: every shown item exists in the original.
      if (text.slice(ev.start, ev.end) !== ev.quote) {
        violations.push({ requestId, field: field.key, quote: ev.quote, rule: 'quote is not an exact source span' });
      }
      if (!text.includes(ev.quote)) {
        violations.push({ requestId, field: field.key, quote: ev.quote, rule: 'quote not found in original request' });
      }
      if (ev.state === 'confirmed') {
        // 2. No hedged / vague wording may be shown as Confirmed.
        const hit = ev.quote.match(HEDGE_OR_VAGUE_ORACLE);
        if (hit) {
          violations.push({
            requestId,
            field: field.key,
            quote: ev.quote,
            rule: `hedged/vague wording shown as Confirmed ("${hit[0]}")`,
          });
        }
        // 3. A confirmed deadline needs a calendar date, not a relative phrase.
        if (field.key === 'deadline' && !CALENDAR_DATE_ORACLE.test(ev.quote)) {
          violations.push({ requestId, field: field.key, quote: ev.quote, rule: 'deadline confirmed without a calendar date' });
        }
        // 4. A confirmed budget needs a currency amount.
        if (field.key === 'budget' && !CURRENCY_AMOUNT_ORACLE.test(ev.quote)) {
          violations.push({ requestId, field: field.key, quote: ev.quote, rule: 'budget confirmed without a currency amount' });
        }
      }
    }

    if (field.state === 'confirmed') {
      // 5. A confirmed value must not be the unresolved placeholder.
      if (field.value === 'To be confirmed' || !field.value.trim()) {
        violations.push({ requestId, field: field.key, quote: field.value, rule: 'confirmed field has no value' });
      }
      for (const phrase of forbidden) {
        const needle = normalise(phrase);
        if (needle && normalise(field.value).includes(needle)) {
          violations.push({ requestId, field: field.key, quote: field.value, rule: `forbidden phrase "${phrase}" leaked into value` });
        }
        for (const ev of field.evidence) {
          if (ev.state === 'confirmed' && normalise(ev.quote).includes(needle)) {
            violations.push({ requestId, field: field.key, quote: ev.quote, rule: `forbidden phrase "${phrase}" shown as Confirmed` });
          }
        }
      }
    }
  }
  return violations;
}

describe('10 labelled requests — Evidence Guard', () => {
  it('shows zero invented, hedged, vague or undated items as Confirmed', () => {
    const violations: GuardViolation[] = [];
    for (const req of LABELLED_REQUESTS) {
      const res = analyzeRequest(req.text, { now: TEST_NOW });
      violations.push(...auditEvidenceGuard(res, req.id, req.mustNotConfirmQuotes));
    }
    if (violations.length > 0) console.error(violations);
    expect(violations).toEqual([]);
    expect(LABELLED_REQUESTS).toHaveLength(10);
  });

  it('drops model quotes that are not verbatim in the request', () => {
    const aiItems: RawAiItem[] = [
      { field: 'budget', quote: 'budget is $10,000' },
      { field: 'deliverable', quote: 'a mobile app' },
      { field: 'deadline', quote: 'by 1 May 2027' },
    ];
    const res = analyzeRequest('We need a 6-page website for our bakery.', { aiItems, engine: 'gemini+rules', model: 'test-model' });
    expect(res.stats.modelItems).toBe(3);
    expect(res.stats.verifiedQuotes).toBe(0);
    expect(res.stats.droppedQuotes).toBe(3);
    expect(res.fields.find((f) => f.key === 'deliverable')?.value).toBe('Website');
    expect(res.fields.find((f) => f.key === 'budget')?.state).toBe('missing');
    expect(res.fields.find((f) => f.key === 'deadline')?.state).toBe('missing');
  });

  it('ignores a model-proposed state and decides from the sentence in code', () => {
    const text = 'We need a website. A members area would be nice.';
    const aiItems = [
      { field: 'features', quote: 'A members area would be nice', state: 'confirmed', value: 'Members area' },
      { field: 'signoff', quote: 'A members area would be nice', state: 'unclear' },
    ];
    const res = analyzeRequest(text, { aiItems, engine: 'gemini+rules', model: 'test-model' });
    const features = res.fields.find((f) => f.key === 'features')!;
    expect(res.stats.modelItems).toBe(2);
    expect(res.stats.droppedQuotes).toBe(0);
    expect(features.state).toBe('unclear');
    expect(features.value).toBe('To be confirmed');
    expect(features.value).not.toContain('Members area');
    const ev = features.evidence[0];
    expect(ev.source).toBe('ai');
    expect(ev.state).toBe('unclear');
    expect(ev.reason).toMatch(/Hedged with/i);
  });

  it('confirms a verified, unhedged model quote and drops invalid fields', () => {
    const text = 'We need a website. A searchable FAQ page is required.';
    const aiItems = [
      { field: 'features', quote: 'A searchable FAQ page is required' },
      { field: 'not_a_field', quote: 'A searchable FAQ page is required' },
      { field: 'features', quote: 'x' },
    ];
    const res = analyzeRequest(text, { aiItems, engine: 'gemini+rules', model: 'test-model' });
    expect(res.stats.modelItems).toBe(3);
    expect(res.stats.verifiedQuotes).toBe(1);
    expect(res.stats.droppedQuotes).toBe(2);
    const features = res.fields.find((f) => f.key === 'features')!;
    expect(features.state).toBe('confirmed');
    expect(features.value).toMatch(/searchable FAQ page/i);
  });

  it('never lets a hedged quote become Confirmed even when the model suggests it', () => {
    const text = 'We need a 5,000-word ebook by next month. Our budget is around $2,000.';
    const aiItems = [
      { field: 'budget', quote: 'around $2,000' },
      { field: 'deadline', quote: 'next month' },
    ];
    const res = analyzeRequest(text, { aiItems, engine: 'gemini+rules' });
    expect(res.fields.find((f) => f.key === 'budget')?.state).toBe('unclear');
    expect(res.fields.find((f) => f.key === 'deadline')?.state).toBe('unclear');
    expect(res.fields.find((f) => f.key === 'budget')?.value).toBe('To be confirmed');
    expect(res.fields.find((f) => f.key === 'deadline')?.value).toBe('To be confirmed');
  });
});

describe('10 labelled requests — states, Question Priority and ranking', () => {
  const results = LABELLED_REQUESTS.map((req) => ({ req, res: analyzeRequest(req.text, { now: TEST_NOW }) }));

  it('assigns the expected Confirmed / Unclear / Missing state to every field', () => {
    const mismatches: string[] = [];
    for (const { req, res } of results) {
      for (const key of FIELD_KEYS) {
        const field = res.fields.find((f) => f.key === key)!;
        if (field.state !== req.expectedStates[key]) {
          mismatches.push(`${req.id}.${key}: expected ${req.expectedStates[key]}, got ${field.state} (${field.why})`);
        }
      }
      expect(res.fields.map((f) => f.key)).toEqual([...FIELD_KEYS]);
    }
    expect(mismatches).toEqual([]);
  });

  it('surfaces at least 80% of labelled gaps as questions and ranks them by impact', () => {
    let expectedTotal = 0;
    let coveredTotal = 0;
    const report: {
      id: string;
      title: string;
      expectedGaps: FieldKey[];
      coveredGaps: FieldKey[];
      missingGaps: FieldKey[];
      coverage: number;
      questionOrder: FieldKey[];
      top3: FieldKey[];
      top3Matches: boolean;
      engine: string;
      counts: AnalysisResult['counts'];
    }[] = [];

    for (const { req, res } of results) {
      const withQuestion = res.fields.filter((f) => f.question.trim().length > 0);
      const questionKeys = new Set(withQuestion.map((f) => f.key));
      const covered = req.expectedGaps.filter((k) => {
        const f = res.fields.find((x) => x.key === k)!;
        return questionKeys.has(k) && f.questionRank > 0;
      });
      const missed = req.expectedGaps.filter((k) => !covered.includes(k));

      expectedTotal += req.expectedGaps.length;
      coveredTotal += covered.length;

      // Ranking: ranks are 1..n and scores never increase down the list.
      const ranks = withQuestion.map((f) => f.questionRank).sort((a, b) => a - b);
      expect(ranks).toEqual(withQuestion.map((_, i) => i + 1));
      const sortedByScore = withQuestion
        .slice()
        .sort((a, b) => b.questionScore - a.questionScore || b.weight - a.weight);
      expect(sortedByScore.map((f) => f.questionRank)).toEqual(withQuestion.map((_, i) => i + 1));

      // Questions are only produced for fields with a gap (unclear/missing or leftover unclear evidence).
      for (const f of withQuestion) {
        const hasUnclear = f.evidence.some((e) => e.state === 'unclear');
        expect(['unclear', 'missing'].includes(f.state) || hasUnclear).toBe(true);
      }

      // Top-3 order is the expected impact order (or all remaining questions when there are fewer than 3).
      const top3 = withQuestion.slice().sort((a, b) => a.questionRank - b.questionRank).slice(0, 3).map((f) => f.key);
      const top3Matches = JSON.stringify(top3) === JSON.stringify(req.expectedTop3);

      report.push({
        id: req.id,
        title: req.title,
        expectedGaps: req.expectedGaps,
        coveredGaps: covered,
        missingGaps: missed,
        coverage: req.expectedGaps.length === 0 ? 1 : covered.length / req.expectedGaps.length,
        questionOrder: withQuestion.slice().sort((a, b) => a.questionRank - b.questionRank).map((f) => f.key),
        top3,
        top3Matches,
        engine: res.engine,
        counts: res.counts,
      });

      expect(top3Matches, `${req.id}: expected top3 ${req.expectedTop3.join(', ')} but got ${top3.join(', ')}`).toBe(true);
    }

    const coverage = coveredTotal / expectedTotal;
    mkdirSync('reports', { recursive: true });
    writeFileSync(
      'reports/evaluation.json',
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          requests: LABELLED_REQUESTS.length,
          expectedGaps: expectedTotal,
          coveredGaps: coveredTotal,
          gapCoverage: Number(coverage.toFixed(4)),
          perRequest: report,
        },
        null,
        2
      ),
      'utf8'
    );

    expect(expectedTotal).toBeGreaterThan(0);
    expect(coverage).toBeGreaterThanOrEqual(0.8);
  });

  it('keeps unresolved values as "To be confirmed" and confirmed values editable-ready', () => {
    for (const { res } of results) {
      for (const f of res.fields) {
        if (f.state === 'confirmed') {
          expect(f.value, `${f.key} confirmed value`).not.toBe('To be confirmed');
          expect(f.evidence.some((e) => e.state === 'confirmed')).toBe(true);
        } else {
          expect(f.value).toBe('To be confirmed');
          expect(f.evidence.some((e) => e.state === 'confirmed')).toBe(false);
        }
      }
    }
  });
});

describe('analysis output shape', () => {
  it('marks vague terms in the original request and defaults to rules-only', () => {
    const res = analyzeRequest(
      "We need a modern website with online ordering maybe. Launch ASAP. Budget is affordable and flexible."
    );
    expect(res.engine).toBe('rules-only');
    expect(res.model).toBeNull();
    const terms = res.flaggedTerms.map((t) => t.term.toLowerCase());
    expect(terms).toContain('modern');
    expect(terms).toContain('maybe');
    expect(terms).toContain('asap');
    expect(terms).toContain('affordable');
    for (const t of res.flaggedTerms) {
      expect(res.originalText.slice(t.start, t.end)).toBe(t.term);
    }
  });

  it('returns nine fields in a fixed order and counts that add up', () => {
    const res = analyzeRequest('Hello, we need something nice.');
    expect(res.fields.map((f) => f.key)).toEqual([...FIELD_KEYS]);
    expect(res.counts.confirmed + res.counts.unclear + res.counts.missing).toBe(9);
    expect(res.counts.missing).toBeGreaterThan(0);
  });
});

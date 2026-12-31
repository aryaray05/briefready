import { describe, expect, it } from 'vitest';
import { analyzeRequest } from '../lib/analyzer';
import type { AnalysisResult, FieldKey } from '../lib/types';

/** All evidence-rule tests are pinned to 31 December 2026. */
export const TEST_NOW = '2026-12-31T12:00:00Z';

function run(text: string, aiItems?: unknown[]): AnalysisResult {
  return analyzeRequest(text, { now: TEST_NOW, aiItems: aiItems ?? [], engine: aiItems ? 'gemini+rules' : undefined });
}

function field(res: AnalysisResult, key: FieldKey) {
  return res.fields.find((f) => f.key === key)!;
}

describe('Task 1 — deadline evidence rules', () => {
  it('a date with no deadline cue is not a deadline mention (office opening date)', () => {
    const res = run('Our office opened on 3 March 2019.');
    const d = field(res, 'deadline');
    expect(d.state).toBe('missing');
    expect(d.evidence).toEqual([]);
  });

  it('a past date is Unclear, never Confirmed', () => {
    const res = run('Deadline is 1 January 2020.');
    const d = field(res, 'deadline');
    expect(d.state).toBe('unclear');
    expect(d.value).toBe('To be confirmed');
    expect(d.evidence.length).toBeGreaterThan(0);
    expect(d.evidence[0].reason).toMatch(/past/i);
  });

  it('two different deadlines in one message are Unclear, both quotes shown, question quotes both', () => {
    const res = run('Launch by 10 January 2027. We need it before 5 February 2027.');
    const d = field(res, 'deadline');
    expect(d.state).toBe('unclear');
    expect(d.value).toBe('To be confirmed');
    const quotes = d.evidence.map((e) => e.quote);
    expect(quotes.some((q) => /10 January 2027/.test(q))).toBe(true);
    expect(quotes.some((q) => /5 February 2027/.test(q))).toBe(true);
    expect(d.evidence.every((e) => e.state === 'unclear')).toBe(true);
    expect(d.question).toMatch(/10 January 2027/);
    expect(d.question).toMatch(/5 February 2027/);
    expect(d.questionRank).toBeGreaterThan(0);
  });

  it('a single future deadline with a cue is Confirmed', () => {
    const res = run('Launch by 15 January 2027.');
    const d = field(res, 'deadline');
    expect(d.state).toBe('confirmed');
    expect(d.value).toMatch(/15 January 2027/);
  });

  it('applies the deadline cue and past-date rules to AI quotes too', () => {
    const noCue = run('Our office opened on 3 March 2019.', [
      { field: 'deadline', quote: '3 March 2019' },
    ]);
    expect(field(noCue, 'deadline').state).toBe('missing');

    const past = run('Launch by 1 January 2020.', [
      { field: 'deadline', quote: 'by 1 January 2020' },
    ]);
    expect(field(past, 'deadline').state).toBe('unclear');
    expect(field(past, 'deadline').evidence[0].quote).toBe('by 1 January 2020');
    expect(field(past, 'deadline').evidence[0].reason).toMatch(/past/i);
  });
});

describe('Task 1 — budget evidence rules', () => {
  it('product prices ("500 rupees products") are not budget evidence', () => {
    const res = run('We have 500 rupees products.');
    const b = field(res, 'budget');
    expect(b.state).toBe('missing');
    expect(b.evidence).toEqual([]);
  });

  it('an amount with no budget cue is Unclear', () => {
    const res = run('The whole project came up at ₹50,000.');
    const b = field(res, 'budget');
    expect(b.state).toBe('unclear');
    expect(b.value).toBe('To be confirmed');
    expect(b.evidence.length).toBeGreaterThan(0);
    expect(b.evidence.every((e) => e.state === 'unclear')).toBe(true);
  });

  it('two different budgets in one message are Unclear, both quotes shown, question quotes both', () => {
    const res = run('Budget is ₹10,000. Actually we can go up to ₹50,000.');
    const b = field(res, 'budget');
    expect(b.state).toBe('unclear');
    expect(b.value).toBe('To be confirmed');
    const quotes = b.evidence.map((e) => e.quote);
    expect(quotes.some((q) => /10,000/.test(q))).toBe(true);
    expect(quotes.some((q) => /50,000/.test(q))).toBe(true);
    expect(b.evidence.every((e) => e.state === 'unclear')).toBe(true);
    expect(b.question).toMatch(/10,000/);
    expect(b.question).toMatch(/50,000/);
    expect(b.questionRank).toBeGreaterThan(0);
  });

  it('a range is one budget value and stays Confirmed', () => {
    const res = run('Our budget is between $2,000 and $3,000.');
    const b = field(res, 'budget');
    expect(b.state).toBe('confirmed');
    expect(b.evidence).toHaveLength(1);
    expect(b.value).toMatch(/\$2,000/);
    expect(b.value).toMatch(/\$3,000/);
  });

  it('"budget is not decided yet. Maybe ₹5000." → Budget Unclear and Features Missing', () => {
    const res = run('Our budget is not decided yet. Maybe ₹5000.');
    expect(field(res, 'budget').state).toBe('unclear');
    const f = field(res, 'features');
    expect(f.state).toBe('missing');
    expect(f.evidence).toEqual([]);
    expect(f.value).toBe('To be confirmed');
  });

  it('applies the budget cue and product-price rules to AI quotes too', () => {
    const noCue = run('We discussed $5,000 for the whole job.', [
      { field: 'budget', quote: '$5,000' },
    ]);
    expect(field(noCue, 'budget').state).toBe('unclear');
    expect(field(noCue, 'budget').evidence[0].quote).toContain('$5,000');
    expect(field(noCue, 'budget').evidence[0].reason).toMatch(/budget cue/i);

    const priced = run('We sell 500 rupees products.', [
      { field: 'budget', quote: '500 rupees products' },
    ]);
    expect(field(priced, 'budget').state).toBe('missing');
    expect(field(priced, 'budget').evidence).toEqual([]);

    const each = run('Our mugs are ₹200 each.', [{ field: 'budget', quote: '₹200 each' }]);
    expect(field(each, 'budget').state).toBe('missing');
  });
});

describe('Task 1 — money is never filed under Features', () => {
  it('rule extraction skips money pieces but keeps real features', () => {
    const res = run('We need a website with a ₹5000 deposit and a contact form.');
    const f = field(res, 'features');
    expect(f.evidence.some((e) => /5000|₹/.test(e.quote))).toBe(false);
    expect(f.state).toBe('confirmed');
    expect(f.value).toMatch(/contact form/i);
    expect(f.value).not.toMatch(/5000|₹/);
  });

  it('AI feature quotes that are money are rejected', () => {
    const res = run('We need a website with a ₹5000 deposit.', [
      { field: 'features', quote: '₹5000 deposit' },
    ]);
    expect(field(res, 'features').state).toBe('missing');
    expect(field(res, 'features').evidence).toEqual([]);
  });

  it('product prices and budget amounts never leak into the Features value', () => {
    const res = run('Our budget is not decided yet. Maybe ₹5000.');
    expect(field(res, 'features').value).not.toMatch(/5000|₹/);
  });
});

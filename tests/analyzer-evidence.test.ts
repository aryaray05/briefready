import { describe, expect, it } from 'vitest';
import { analyzeRequest } from '../lib/analyzer';
import { splitSentences } from '../lib/text';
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

describe('Task 2 — money variants', () => {
  it('Budget is Rs 25,000 → Budget Confirmed', () => {
    const res = run('Budget is Rs 25,000.');
    const b = field(res, 'budget');
    expect(b.state).toBe('confirmed');
    expect(b.value).toMatch(/Rs 25,000/);
  });

  it('Budget is Rs. 25,000 for the website → Budget Confirmed (Rs. does not end a sentence)', () => {
    const sentences = splitSentences('Budget is Rs. 25,000 for the website.');
    expect(sentences).toHaveLength(1);
    const res = run('Budget is Rs. 25,000 for the website.');
    const b = field(res, 'budget');
    expect(b.state).toBe('confirmed');
    expect(b.value).toMatch(/Rs\. 25,000/);
  });

  it('Budget is 2 lakh → Budget Confirmed', () => {
    const res = run('Budget is 2 lakh.');
    const b = field(res, 'budget');
    expect(b.state).toBe('confirmed');
    expect(b.value).toMatch(/2 lakh/i);
  });

  it('Budget around 40k → Budget Unclear', () => {
    const res = run('Budget around 40k.');
    const b = field(res, 'budget');
    expect(b.state).toBe('unclear');
    expect(b.evidence.length).toBeGreaterThan(0);
    expect(b.evidence.every((e) => e.state === 'unclear')).toBe(true);
  });

  it('15 hazaar budget hai → Budget Confirmed', () => {
    const res = run('15 hazaar budget hai.');
    const b = field(res, 'budget');
    expect(b.state).toBe('confirmed');
    expect(b.value).toMatch(/15 hazaar/i);
  });

  it('We have 10k followers → Budget Missing (bare 40k is money only next to a budget cue)', () => {
    const res = run('We have 10k followers.');
    const b = field(res, 'budget');
    expect(b.state).toBe('missing');
    expect(b.evidence).toEqual([]);
    expect(res.fields.find((f) => f.key === 'features')?.value).not.toMatch(/10k/i);
  });

  it('an AI quote of a bare scale amount with no budget cue is not budget evidence', () => {
    const res = run('We have 10k followers.', [{ field: 'budget', quote: '10k' }]);
    expect(field(res, 'budget').state).toBe('missing');
    expect(field(res, 'budget').evidence).toEqual([]);
  });
});

describe('Task 2 — product words, festivals, "something like X" and Hindi hedges', () => {
  it('Build a 5 page site with contact form → Deliverable Confirmed (website)', () => {
    const res = run('Build a 5 page site with contact form.');
    const d = field(res, 'deliverable');
    expect(d.state).toBe('confirmed');
    expect(d.value).toMatch(/website/i);
    expect(field(res, 'features').state).toBe('confirmed');
    expect(field(res, 'features').value).toMatch(/contact form/i);
  });

  it('Login is required. No payment gateway. → Login listed, payment gateway never listed as wanted', () => {
    const res = run('Login is required. No payment gateway.');
    const f = field(res, 'features');
    expect(f.state).toBe('confirmed');
    expect(f.value).toMatch(/login/i);
    expect(f.value).not.toMatch(/payment gateway/i);
    expect(f.evidence.filter((e) => e.state === 'confirmed').some((e) => /payment gateway/i.test(e.quote))).toBe(false);
    expect(f.evidence.some((e) => /payment gateway/i.test(e.quote))).toBe(true);
  });

  it('recognises sign-up, UPI and payment gateway as features', () => {
    const res = run('We need a website with sign-up, UPI and payment gateway.');
    const f = field(res, 'features');
    expect(f.state).toBe('confirmed');
    expect(f.value).toMatch(/sign-up/i);
    expect(f.value).toMatch(/UPI/i);
    expect(f.value).toMatch(/payment gateway/i);
  });

  it('Want it before Diwali → Deadline Unclear', () => {
    const res = run('We need a website. Want it before Diwali.');
    const d = field(res, 'deadline');
    expect(d.state).toBe('unclear');
    expect(d.value).toBe('To be confirmed');
    expect(d.evidence.some((e) => /before Diwali/i.test(e.quote))).toBe(true);
    expect(res.flaggedTerms.some((t) => /before Diwali/i.test(t.term) && t.kind === 'date')).toBe(true);
  });

  it('Can you make something like Zomato for my tiffin service? → Deliverable Unclear', () => {
    const res = run('Can you make something like Zomato for my tiffin service?');
    const d = field(res, 'deliverable');
    expect(d.state).toBe('unclear');
    expect(d.value).toBe('To be confirmed');
    expect(d.evidence.some((e) => /something like Zomato/i.test(e.quote))).toBe(true);
  });

  it('shayad online payment bhi chahiye website mein → Features Unclear', () => {
    const res = run('shayad online payment bhi chahiye website mein');
    const f = field(res, 'features');
    expect(f.state).toBe('unclear');
    expect(f.value).toBe('To be confirmed');
    expect(f.evidence.some((e) => /online payment/i.test(e.quote))).toBe(true);
    expect(res.flaggedTerms.some((t) => /shayad/i.test(t.term) && t.kind === 'hedge')).toBe(true);
  });

  it('lagbhag and ho sake to are treated as hedges', () => {
    const budget = run('Budget lagbhag 40k.');
    expect(field(budget, 'budget').state).toBe('unclear');
    expect(budget.flaggedTerms.some((t) => /lagbhag/i.test(t.term) && t.kind === 'hedge')).toBe(true);

    const deadline = run('Ho sake to launch by 15 January 2027.');
    const d = field(deadline, 'deadline');
    expect(d.state).toBe('unclear');
    expect(d.evidence.some((e) => /ho sake to/i.test(e.flags.join(' ')))).toBe(true);
    expect(deadline.flaggedTerms.some((t) => /ho sake to/i.test(t.term) && t.kind === 'hedge')).toBe(true);
  });
});

describe('Round 3 Part A — regression fixes', () => {
  it.each([
    'I need a website asap.',
    'We need a website urgently.',
    'We need it live ASAP.',
  ])('%s keeps the deadline Unclear without a calendar date', (text) => {
    const deadline = field(run(text), 'deadline');
    expect(deadline.state).toBe('unclear');
    expect(deadline.value).toBe('To be confirmed');
    expect(deadline.evidence.length).toBeGreaterThan(0);
  });

  it('keeps a named color palette as design direction', () => {
    const style = field(run('Make the website pink and white.'), 'style');
    expect(style.state).toBe('confirmed');
    expect(style.value.toLowerCase()).toContain('pink');
    expect(style.value.toLowerCase()).toContain('white');
  });

  it('recognizes a snow effect as a requested feature', () => {
    const features = field(run('Add snow effect.'), 'features');
    expect(features.state).toBe('confirmed');
    expect(features.value.toLowerCase()).toContain('snow effect');
  });

  it('keeps a plain number after Budget Unclear until a currency is supplied', () => {
    const budget = field(run('Budget is 20000.'), 'budget');
    expect(budget.state).toBe('unclear');
    expect(budget.value).toBe('To be confirmed');
    expect(budget.evidence.length).toBeGreaterThan(0);
  });

  it('keeps a date without a year Unclear until the full calendar date is supplied', () => {
    const deadline = field(run('Need it by 15 January.'), 'deadline');
    expect(deadline.state).toBe('unclear');
    expect(deadline.value).toBe('To be confirmed');
  });

  it.each([
    'Our products cost ₹200.',
    'Our last website cost us ₹10,000.',
  ])('%s is not budget evidence', (text) => {
    expect(field(run(text), 'budget').state).not.toBe('confirmed');
  });

  it('keeps a complete calendar deadline and an explicit currency budget Confirmed', () => {
    const result = run('Budget is ₹25,000. Launch by 15 March 2027.');
    expect(field(result, 'budget').state).toBe('confirmed');
    expect(field(result, 'deadline').state).toBe('confirmed');
  });
});

import { describe, expect, it } from 'vitest';
import { analyzeRequest } from '../lib/analyzer';
import { analyzeScopeFollowup, type ScopeVersionField } from '../lib/scope-guard';
import followups from './fixtures/scope-followups-15.json';

const baseline: ScopeVersionField[] = [
  { key: 'deliverable', label: 'Deliverable', state: 'confirmed', value: 'Website' },
  { key: 'pages', label: 'Pages', state: 'confirmed', value: '5 pages' },
  { key: 'features', label: 'Features', state: 'confirmed', value: 'Contact form' },
  { key: 'content', label: 'Content', state: 'missing', value: 'To be confirmed' },
  { key: 'style', label: 'Style', state: 'missing', value: 'To be confirmed' },
  { key: 'deadline', label: 'Deadline', state: 'confirmed', value: '15 March 2027' },
  { key: 'budget', label: 'Budget', state: 'confirmed', value: '₹40,000' },
  { key: 'signoff', label: 'Sign-off', state: 'missing', value: 'To be confirmed' },
  { key: 'audience', label: 'Audience', state: 'missing', value: 'To be confirmed' },
];

const analyze = async (text: string) => analyzeRequest(text, { now: '2027-01-01T00:00:00Z' });

describe('Scope Guard follow-up classification', () => {
  it('classifies all 15 labelled follow-ups without a false no-change result', async () => {
    for (const sample of followups) {
      const report = await analyzeScopeFollowup(sample.text, baseline, analyze);
      if ('category' in sample) {
        expect(report.items.some((item) => item.category === sample.category && item.fieldKey === sample.field), sample.id).toBe(true);
      }
      if ('review' in sample && sample.review) expect(report.needsReview.length, sample.id).toBeGreaterThan(0);
      if ('noChange' in sample && sample.noChange) {
        expect(report.noChangesDetected, sample.id).toBe(true);
        expect(report.needsReview, sample.id).toHaveLength(0);
      }
      if ('unclear' in sample && sample.unclear) {
        expect(report.items.find((item) => item.fieldKey === sample.field)?.state, sample.id).toBe('unclear');
      }
      if ('effect' in sample && sample.effect) expect(report.impact[sample.effect as keyof typeof report.impact], sample.id).toBe(true);
      for (const item of report.items) expect(sample.text.includes(item.quote), `${sample.id}: ${item.quote}`).toBe(true);
    }
  });

  it('finds a new feature and an earlier deadline in the same sentence', async () => {
    const text = 'Can you also add a blog and deliver one week earlier?';
    const report = await analyzeScopeFollowup(text, baseline, analyze);
    expect(report.items.some((item) => item.category === 'New' && item.fieldKey === 'features' && /blog/i.test(item.value))).toBe(true);
    expect(report.items.some((item) => item.category === 'Changed' && item.fieldKey === 'deadline' && item.state === 'unclear')).toBe(true);
    expect(report.impact.budget).toBe(true);
    expect(report.impact.deadline).toBe(true);
  });

  it('does not call an evidence-bearing sentence unchanged when another clause is unclassified', async () => {
    const report = await analyzeScopeFollowup(
      'The agreed budget remains ₹40,000, and our founder is visiting next month.',
      baseline,
      analyze
    );
    expect(report.noChangesDetected).toBe(false);
    expect(report.needsReview.some((line) => line.includes('our founder is visiting next month.'))).toBe(true);
  });
});

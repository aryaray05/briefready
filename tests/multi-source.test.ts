import { describe, expect, it } from 'vitest';
import { analyzeRequest } from '../lib/analyzer';
import { analyzeSources } from '../lib/multi-source';
import { parseWhatsAppExport, type SourceDocument } from '../lib/source-documents';
import sourceSet from './fixtures/multi-source-10.json';

const analyzeText = async (text: string) => analyzeRequest(text, { now: '2027-01-01T00:00:00Z' });

function field(result: Awaited<ReturnType<typeof analyzeSources>>, key: string) {
  return result.fields.find((item) => item.key === key)!;
}

describe('named multi-source analysis', () => {
  it('detects every planted conflict in the labelled ten-document set and traces each quote', async () => {
    const result = await analyzeSources(sourceSet as SourceDocument[], analyzeText);
    const budget = field(result, 'budget');
    const deadline = field(result, 'deadline');
    const pages = field(result, 'pages');
    const features = field(result, 'features');

    expect(budget.state).toBe('unclear');
    expect(budget.question).toContain('₹40,000');
    expect(budget.question).toContain('₹50,000');
    expect(deadline.state).toBe('unclear');
    expect(deadline.question).toContain('15 March 2027');
    expect(deadline.question).toContain('1 April 2027');
    expect(pages.state).toBe('unclear');
    expect(pages.question).toMatch(/5-page/);
    expect(pages.question).toMatch(/7-page/);
    expect(features.state).toBe('unclear');
    expect(features.question).toMatch(/blog/i);
    expect(features.evidence.some((item) => item.value === 'Contact form')).toBe(true);
    expect(features.evidence.some((item) => item.value === 'Online payments')).toBe(true);

    const allEvidence = result.fields.flatMap((item) => item.evidence);
    expect(allEvidence.length).toBeGreaterThan(0);
    expect(allEvidence.every((item) => item.sourceName && item.location)).toBe(true);
    expect(allEvidence.some((item) => item.sourceName === 'WhatsApp export' && item.location?.includes('3/1/27, 10:00 AM'))).toBe(true);
    expect(budget.evidence.some((item) => item.quote.includes('99,000'))).toBe(false);
    expect(result.originalText).not.toContain('changed the subject');
  });

  it('keeps repeated values confirmed and combines feature lists from different sources', async () => {
    const sources: SourceDocument[] = [
      { id: 'one', name: 'Brief', kind: 'text', text: 'Budget is ₹40,000. We need 5 pages. Launch by 15 March 2027. We need a blog.' },
      { id: 'two', name: 'Email', kind: 'text', text: 'Budget is ₹40,000. We need 5 pages. Launch by 15 March 2027. We need a contact form.' },
    ];
    const result = await analyzeSources(sources, analyzeText);

    expect(field(result, 'budget').state).toBe('confirmed');
    expect(field(result, 'pages').state).toBe('confirmed');
    expect(field(result, 'deadline').state).toBe('confirmed');
    expect(field(result, 'features').state).toBe('confirmed');
    expect(field(result, 'features').value).toContain('Blog');
    expect(field(result, 'features').value).toContain('Contact form');
    expect(field(result, 'budget').evidence).toHaveLength(2);
  });

  it('strips WhatsApp timestamps and system lines and exposes sender names for client selection', () => {
    const parsed = parseWhatsAppExport(
      '[3/1/27, 10:00 AM] Client: First line\ncontinued client message\n[3/1/27, 10:02 AM] Freelancer: Private detail\n[3/1/27, 10:05 AM] Client changed the subject to Project'
    );

    expect(parsed.isWhatsApp).toBe(true);
    expect(parsed.senderNames).toEqual(['Client', 'Freelancer']);
    expect(parsed.removedSystemLines).toBe(1);
    expect(parsed.messages.find((item) => item.sender === 'Client')?.text).toContain('continued client message');
  });
});

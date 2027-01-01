import { describe, expect, it } from 'vitest';
import { Buffer } from 'node:buffer';
import { analyzeRequest } from '../lib/analyzer';
import {
  buildClientReplyAnalysisText,
  createClientRequestPayload,
  encodeClientLink,
  parseClientLink,
  type ClientReplyPayload,
  type ClientRequestPayload,
} from '../lib/client-clarification';
import { initQuestionState } from '../lib/workspace';

const REQUEST: ClientRequestPayload = {
  version: 1,
  type: 'request',
  id: 'review-123',
  questions: [
    {
      id: 'q-deadline',
      fieldKey: 'deadline',
      fieldLabel: 'Deadline',
      question: 'What exact date do you need?',
      currentValue: 'To be confirmed',
    },
  ],
  confirmedLines: [
    {
      fieldKey: 'deliverable',
      fieldLabel: 'Deliverable',
      value: 'Website',
      quote: 'We need a website.',
    },
  ],
};

describe('client clarification links', () => {
  it('round-trips validated request and reply data through a URL hash', () => {
    const reply: ClientReplyPayload = {
      version: 1,
      type: 'reply',
      id: REQUEST.id,
      answers: [
        {
          id: 'a-deadline',
          questionId: 'q-deadline',
          fieldKey: 'deadline',
          fieldLabel: 'Deadline',
          currentValue: 'To be confirmed',
          answer: '15 March 2027',
        },
      ],
      corrections: [],
    };

    for (const payload of [REQUEST, reply]) {
      const link = `https://briefready.example/briefready/${encodeClientLink(payload)}`;
      const parsed = parseClientLink(link);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) expect(parsed.payload).toEqual(payload);
    }
  });

  it('rejects malformed, oversized and schema-invalid links with friendly errors', () => {
    expect(parseClientLink('#briefready=%%%').ok).toBe(false);
    expect(parseClientLink(`#briefready=${'a'.repeat(20_000)}`).ok).toBe(false);
    const invalid = `#briefready=${Buffer.from(
      JSON.stringify({ ...REQUEST, questions: [{ ...REQUEST.questions[0], fieldKey: 'untrusted' }] })
    ).toString('base64url')}`;
    expect(parseClientLink(invalid).ok).toBe(false);
  });

  it('shares only open questions and confirmed lines', () => {
    const result = analyzeRequest('We need a website.');
    const fields = result.fields.map((field) => ({ ...field, state: field.key === 'deliverable' ? 'confirmed' as const : field.state, value: field.key === 'deliverable' ? 'Website' : field.value }));
    const questions = initQuestionState(fields).questions;
    const payload = createClientRequestPayload('review-123', fields, questions);

    expect(payload.type).toBe('request');
    expect(payload.confirmedLines).toEqual([
      expect.objectContaining({ fieldKey: 'deliverable', value: 'Website' }),
    ]);
    expect(payload.questions.length).toBeGreaterThan(0);
    expect(payload.questions.every((question) => question.fieldKey !== 'deliverable')).toBe(true);
  });

  it('uses field cues so the shared rules classify client replies consistently', () => {
    const cases = [
      { fieldKey: 'deadline' as const, answer: 'soon', quote: 'soon', state: 'unclear' },
      { fieldKey: 'budget' as const, answer: 'maybe 20k', quote: '20k', state: 'unclear' },
      { fieldKey: 'budget' as const, answer: 'some budget', quote: 'some budget', state: 'unclear' },
      { fieldKey: 'deadline' as const, answer: '2027-03-15', quote: '2027-03-15', state: 'confirmed' },
      { fieldKey: 'budget' as const, answer: '₹25,000', quote: '₹25,000', state: 'confirmed' },
    ];

    for (const example of cases) {
      const analysis = analyzeRequest(
        buildClientReplyAnalysisText([{ fieldKey: example.fieldKey, answer: example.answer }]),
        { now: '2027-01-01T00:00:00Z' }
      );
      const result = analysis.fields.find((item) => item.key === example.fieldKey)!;
      expect(result.state, example.answer).toBe(example.state);
      expect(result.evidence.some((evidence) => evidence.quote.includes(example.quote)), example.answer).toBe(true);
    }
  });
});

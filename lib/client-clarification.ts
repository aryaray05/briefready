import { z } from 'zod';
import type { AnalysisResult, BriefField, Evidence, FieldKey, FieldState, QuestionItem } from './types';
import { FIELD_KEYS } from './types';

export const CLIENT_LINK_PREFIX = '#briefready=';
export const MAX_CLIENT_LINK_CHARS = 14_000;
const MAX_CLIENT_LINK_BYTES = 10_000;

const FieldKeySchema = z.enum(FIELD_KEYS);
const SafeIdSchema = z.string().min(1).max(100);
const ClientQuestionSchema = z.object({
  id: SafeIdSchema,
  fieldKey: FieldKeySchema.nullable(),
  fieldLabel: z.string().min(1).max(80),
  question: z.string().min(1).max(400),
  currentValue: z.string().max(300),
});
const ConfirmedLineSchema = z.object({
  fieldKey: FieldKeySchema,
  fieldLabel: z.string().min(1).max(80),
  value: z.string().min(1).max(300),
  quote: z.string().max(400),
});
const ClientAnswerSchema = z.object({
  id: SafeIdSchema,
  questionId: SafeIdSchema,
  fieldKey: FieldKeySchema.nullable(),
  fieldLabel: z.string().min(1).max(80),
  currentValue: z.string().max(300),
  answer: z.string().min(1).max(500),
});
const ClientCorrectionSchema = z.object({
  id: SafeIdSchema,
  fieldKey: FieldKeySchema,
  fieldLabel: z.string().min(1).max(80),
  currentValue: z.string().min(1).max(300),
  correctedValue: z.string().min(1).max(500),
});

const ClientRequestSchema = z.object({
  version: z.literal(1),
  type: z.literal('request'),
  id: SafeIdSchema,
  questions: z.array(ClientQuestionSchema).max(30),
  confirmedLines: z.array(ConfirmedLineSchema).max(FIELD_KEYS.length),
});

const ClientReplySchema = z.object({
  version: z.literal(1),
  type: z.literal('reply'),
  id: SafeIdSchema,
  answers: z.array(ClientAnswerSchema).max(30),
  corrections: z.array(ClientCorrectionSchema).max(FIELD_KEYS.length),
});

export type ClientRequestPayload = z.infer<typeof ClientRequestSchema>;
export type ClientReplyPayload = z.infer<typeof ClientReplySchema>;
export type ClientLinkPayload = ClientRequestPayload | ClientReplyPayload;
export type ClientLinkParseResult =
  | { ok: true; payload: ClientLinkPayload }
  | { ok: false; error: string };

export interface ClientReplyReviewItem {
  id: string;
  kind: 'answer' | 'correction' | 'note';
  fieldKey: FieldKey | null;
  fieldLabel: string;
  currentValue: string;
  answer: string;
  state: FieldState;
  value: string;
  reason: string;
  evidence: Evidence | null;
}

export function createClientRequestPayload(
  id: string,
  fields: Pick<BriefField, 'key' | 'label' | 'state' | 'value' | 'evidence'>[],
  questions: Pick<QuestionItem, 'id' | 'fieldKey' | 'fieldLabel' | 'text'>[]
): ClientRequestPayload {
  const currentByKey = new Map(fields.map((field) => [field.key, field]));
  return {
    version: 1,
    type: 'request',
    id,
    questions: questions.map((question) => ({
      id: question.id,
      fieldKey: question.fieldKey,
      fieldLabel: question.fieldLabel,
      question: question.text,
      currentValue: question.fieldKey ? (currentByKey.get(question.fieldKey)?.value ?? '').slice(0, 300) : '',
    })),
    confirmedLines: fields
      .filter((field) => field.state === 'confirmed' && field.value.trim().length > 0 && field.value !== 'To be confirmed')
      .map((field) => ({
        fieldKey: field.key,
        fieldLabel: field.label,
        value: field.value.slice(0, 300),
        quote: (field.evidence.find((evidence) => evidence.state === 'confirmed')?.quote ?? field.value).slice(0, 400),
      })),
  };
}

function asBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(token: string): Uint8Array {
  const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export function encodeClientLink(payload: ClientLinkPayload): string {
  const schema = payload.type === 'request' ? ClientRequestSchema : ClientReplySchema;
  const checked = schema.safeParse(payload);
  if (!checked.success) throw new Error('This client link has invalid or incomplete data.');
  const bytes = new TextEncoder().encode(JSON.stringify(checked.data));
  if (bytes.byteLength > MAX_CLIENT_LINK_BYTES) {
    throw new Error('This client link is too large. Remove some questions or shorten their text, then try again.');
  }
  const hash = `${CLIENT_LINK_PREFIX}${asBase64Url(bytes)}`;
  if (hash.length > MAX_CLIENT_LINK_CHARS) {
    throw new Error('This client link is too large. Remove some questions or shorten their text, then try again.');
  }
  return hash;
}

export function parseClientLink(input: string): ClientLinkParseResult {
  const value = input.trim();
  if (!value) return { ok: false, error: 'Paste a BriefReady client link to continue.' };

  const hashStart = value.indexOf('#');
  const hash = value.startsWith('#') ? value : hashStart >= 0 ? value.slice(hashStart) : '';
  if (!hash.startsWith(CLIENT_LINK_PREFIX)) {
    return { ok: false, error: 'This is not a BriefReady client link. Ask the sender to copy the full link.' };
  }

  const token = hash.slice(CLIENT_LINK_PREFIX.length);
  if (hash.length > MAX_CLIENT_LINK_CHARS) {
    return { ok: false, error: 'This client link is too long to open safely. Ask the sender to create a new one.' };
  }
  if (!token || !/^[A-Za-z0-9_-]+$/.test(token)) {
    return { ok: false, error: 'This client link is incomplete or damaged. Ask the sender for a new link.' };
  }

  try {
    const bytes = fromBase64Url(token);
    if (bytes.byteLength > MAX_CLIENT_LINK_BYTES) {
      return { ok: false, error: 'This client link is too large to open safely. Ask the sender to create a new one.' };
    }
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const raw: unknown = JSON.parse(json);
    if (!raw || typeof raw !== 'object' || !('type' in raw)) {
      return { ok: false, error: 'This client link does not contain a valid request or reply.' };
    }
    const schema = raw.type === 'request' ? ClientRequestSchema : raw.type === 'reply' ? ClientReplySchema : null;
    if (!schema) return { ok: false, error: 'This client link has an unsupported format. Ask for a new link.' };
    const checked = schema.safeParse(raw);
    if (!checked.success) {
      return { ok: false, error: 'Some client link details are missing or invalid. Ask the sender for a new link.' };
    }
    return { ok: true, payload: checked.data };
  } catch {
    return { ok: false, error: 'This client link could not be opened. Ask the sender for a new link.' };
  }
}

function promptFor(fieldKey: FieldKey, answer: string): string {
  switch (fieldKey) {
    case 'deadline':
      return `Launch by ${answer}.`;
    case 'budget':
      return `Budget is ${answer}.`;
    case 'deliverable':
    case 'pages':
    case 'features':
      return `We need ${answer}.`;
    case 'content':
      return `The client will provide ${answer}.`;
    case 'style':
      return `Design: ${answer}.`;
    case 'signoff':
      return `Acceptance criteria: ${answer}.`;
    case 'audience':
      return `Audience: ${answer}.`;
  }
}

export function buildClientReplyAnalysisText(items: { fieldKey: FieldKey | null; answer: string }[]): string {
  return items
    .filter((item): item is { fieldKey: FieldKey; answer: string } => item.fieldKey !== null && item.answer.trim().length > 0)
    .map((item) => promptFor(item.fieldKey, item.answer.trim()))
    .join('\n');
}

export function createClientReplyReviewItems(
  reply: ClientReplyPayload,
  analysis: AnalysisResult | null
): ClientReplyReviewItem[] {
  const rawItems: Omit<ClientReplyReviewItem, 'state' | 'value' | 'reason' | 'evidence'>[] = [
    ...reply.answers.map((answer) => ({
      id: answer.id,
      kind: answer.fieldKey === null ? 'note' as const : 'answer' as const,
      fieldKey: answer.fieldKey,
      fieldLabel: answer.fieldLabel,
      currentValue: answer.currentValue,
      answer: answer.answer,
    })),
    ...reply.corrections.map((correction) => ({
      id: correction.id,
      kind: 'correction' as const,
      fieldKey: correction.fieldKey,
      fieldLabel: correction.fieldLabel,
      currentValue: correction.currentValue,
      answer: correction.correctedValue,
    })),
  ];

  return rawItems.map((item) => {
    if (!item.fieldKey) {
      return {
        ...item,
        state: 'unclear',
        value: item.answer,
        reason: 'This answer is for a custom question, so review it as a note.',
        evidence: null,
      };
    }

    const analyzedField = analysis?.fields.find((field) => field.key === item.fieldKey);
    const candidate = analyzedField?.evidence.find((evidence) =>
      item.answer.toLocaleLowerCase().includes(evidence.quote.toLocaleLowerCase())
    ) ?? analyzedField?.evidence[0];
    const state = analyzedField?.state ?? 'missing';
    const evidence = candidate
      ? {
          ...candidate,
          id: `client:${reply.id}:${item.id}`,
          source: 'client' as const,
          quote: item.answer,
          sentence: item.answer,
          start: 0,
          end: item.answer.length,
          value: state === 'confirmed' ? analyzedField?.value ?? item.answer : item.answer,
        }
      : null;
    return {
      ...item,
      state,
      value: state === 'confirmed' ? analyzedField?.value ?? item.answer : item.answer,
      reason: candidate?.reason ?? 'The reply needs a clearer, field-specific answer.',
      evidence,
    };
  });
}

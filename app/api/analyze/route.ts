import { NextResponse } from 'next/server';
import { z } from 'zod';
import { analyzeRequest } from '@/lib/analyzer';
import { MAX_REQUEST_CHARS, MIN_REQUEST_CHARS } from '@/lib/constants';
import { extractQuotesWithGemini } from '@/lib/gemini';

export const runtime = 'nodejs';
export const maxDuration = 30;

const BodySchema = z.object({
  text: z
    .string({ error: 'Send the request as a "text" string.' })
    .trim()
    .min(MIN_REQUEST_CHARS, `Paste a little more detail — at least ${MIN_REQUEST_CHARS} characters.`)
    .max(MAX_REQUEST_CHARS, `Requests are limited to ${MAX_REQUEST_CHARS.toLocaleString('en-US')} characters.`),
});

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

function errorResponse(message: string, code: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status, headers: NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  const startedAt = Date.now();

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return errorResponse('Send a JSON body like {"text": "your client request"}.', 'INVALID_JSON', 400);
  }

  const parsed = BodySchema.safeParse(rawBody);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return errorResponse(first?.message ?? 'Invalid request.', 'INVALID_INPUT', 400);
  }

  const text = parsed.data.text;

  try {
    const gemini = await extractQuotesWithGemini(text);
    const analysis = analyzeRequest(text, {
      aiItems: gemini.ok ? gemini.items : [],
      engine: gemini.ok ? 'gemini+rules' : 'rules-only',
      model: gemini.ok ? gemini.model : null,
      fallbackReason: gemini.ok ? null : gemini.fallbackReason,
      startedAt,
    });
    return NextResponse.json({ analysis }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error('[analyze] unexpected failure:', error instanceof Error ? error.message : 'unknown error');
    return errorResponse(
      'BriefReady could not finish analyzing that request. Nothing was saved — please try again.',
      'ANALYSIS_FAILED',
      500
    );
  }
}

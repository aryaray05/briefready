import { NextResponse } from 'next/server';
import { z } from 'zod';
import { analyzeRequest } from '@/lib/analyzer';
import { MAX_REQUEST_CHARS, MIN_REQUEST_CHARS } from '@/lib/constants';
import { extractQuotesWithGemini } from '@/lib/gemini';
import {
  ANALYZE_RATE_LIMIT,
  ANALYZE_RATE_WINDOW_MS,
  RateLimiter,
  clientIpFromHeaders,
  type RateLimitDecision,
} from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const maxDuration = 30;

// Simple in-memory rate limit: 20 analyses per minute per IP, per server process.
const analyzeLimiter = new RateLimiter(ANALYZE_RATE_LIMIT, ANALYZE_RATE_WINDOW_MS);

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

function errorResponse(message: string, code: string, status: number, extraHeaders: Record<string, string> = {}) {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { ...NO_STORE_HEADERS, ...extraHeaders } }
  );
}

function rateLimitResponse(decision: RateLimitDecision) {
  const seconds = decision.retryAfterSeconds;
  const message = `You’ve reached the limit of ${decision.limit} analyses per minute from this connection. Please wait ${seconds} second${
    seconds === 1 ? '' : 's'
  } and try again.`;
  return errorResponse(message, 'RATE_LIMITED', 429, {
    'Retry-After': String(seconds),
    'X-RateLimit-Limit': String(decision.limit),
    'X-RateLimit-Remaining': '0',
  });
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

  // Valid analyses count towards the limit; malformed requests never reach the model.
  const decision = analyzeLimiter.check(clientIpFromHeaders(request.headers));
  if (!decision.allowed) return rateLimitResponse(decision);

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
    return NextResponse.json(
      { analysis },
      {
        headers: {
          ...NO_STORE_HEADERS,
          'X-RateLimit-Limit': String(decision.limit),
          'X-RateLimit-Remaining': String(decision.remaining),
        },
      }
    );
  } catch (error) {
    console.error('[analyze] unexpected failure:', error instanceof Error ? error.message : 'unknown error');
    return errorResponse(
      'BriefReady could not finish analyzing that request. Please try again.',
      'ANALYSIS_FAILED',
      500
    );
  }
}

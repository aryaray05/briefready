import { analyzeRequest } from './analyzer';

function readErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null;
  const error = (payload as { error?: unknown }).error;
  if (!error || typeof error !== 'object') return null;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' && message.trim().length > 0 ? message : null;
}

function readAnalysis(payload: unknown): unknown {
  if (!payload || typeof payload !== 'object') return null;
  return (payload as { analysis?: unknown }).analysis ?? null;
}

/** Analyze through the API in server builds and with browser rules in static builds. */
export async function analyze(text: string, signal?: AbortSignal): Promise<unknown> {
  if (process.env.BRIEFREADY_STATIC_ANALYZER === 'true') {
    return analyzeRequest(text, {
      aiItems: [],
      engine: 'rules-only',
      model: null,
      fallbackReason: 'Static build: rules checked this request in your browser.',
    });
  }

  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
    signal,
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(
      readErrorMessage(payload) ?? 'BriefReady could not analyze that request. Please try again.'
    );
  }

  return readAnalysis(payload);
}

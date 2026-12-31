import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_GEMINI_MODEL, extractQuotesWithGemini } from '../lib/gemini';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const OK_BODY = {
  candidates: [
    {
      content: {
        parts: [
          {
            text: JSON.stringify({
              items: [{ field: 'deliverable', quote: 'a modern website for our bakery' }],
            }),
          },
        ],
      },
    },
  ],
};

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('Task 10 — Gemini adapter', () => {
  it('defaults to gemini-3.5-flash-lite and sends the key in a header, never the URL', async () => {
    expect(DEFAULT_GEMINI_MODEL).toBe('gemini-3.5-flash-lite');
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse(OK_BODY));
    const res = await extractQuotesWithGemini('We need a modern website for our bakery.', {
      apiKey: 'test-key',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(res.ok).toBe(true);
    expect(res.model).toBe('gemini-3.5-flash-lite');
    expect(res.fallbackReason).toBeNull();
    expect(res.items).toEqual([{ field: 'deliverable', quote: 'a modern website for our bakery' }]);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'
    );
    expect(url).not.toContain('key=');
    expect(url).not.toContain('test-key');
    const headers = init?.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('test-key');

    const body = JSON.parse(String(init?.body)) as {
      generationConfig: Record<string, unknown>;
      contents: unknown[];
      systemInstruction: { parts: { text: string }[] };
    };
    // Task 10: no temperature is sent any more.
    expect(body.generationConfig).not.toHaveProperty('temperature');
    expect(Object.keys(body.generationConfig).sort()).toEqual(['maxOutputTokens', 'responseMimeType']);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.maxOutputTokens).toBe(2048);
    expect(JSON.stringify(body.contents)).toContain('We need a modern website for our bakery.');
    const system = body.systemInstruction.parts[0].text;
    expect(system).toContain('"items":[{"field":"<field key>","quote":"<exact substring from the request>"}]');
    expect(system).toContain('Do NOT decide whether a quote is confirmed, unclear or missing.');
  });

  it('honours an explicit model override', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse(OK_BODY));
    const res = await extractQuotesWithGemini('We need a website.', {
      apiKey: 'k',
      model: 'custom-model',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(res.ok).toBe(true);
    expect(res.model).toBe('custom-model');
    expect(fetchImpl.mock.calls[0][0]).toContain('/models/custom-model:generateContent');
  });

  it('skips the network call with a friendly reason when no key is set', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse(OK_BODY));
    const res = await extractQuotesWithGemini('We need a website.', {
      apiKey: '   ',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(res.ok).toBe(false);
    expect(res.model).toBeNull();
    expect(res.items).toEqual([]);
    expect(res.fallbackReason).toContain('not configured');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('maps an exhausted quota to a friendly fallback reason', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse({ error: {} }, 429));
    const res = await extractQuotesWithGemini('We need a website.', {
      apiKey: 'k',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(res.ok).toBe(false);
    expect(res.fallbackReason).toContain('quota');
    expect(res.fallbackReason).toContain('rules-only');
  });

  it('rejects unreadable JSON and unexpected shapes instead of trusting the model', async () => {
    const unreadable = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({ candidates: [{ content: { parts: [{ text: 'sorry, not json' }] } }] })
    );
    const badJson = await extractQuotesWithGemini('We need a website.', {
      apiKey: 'k',
      fetchImpl: unreadable as unknown as typeof fetch,
    });
    expect(badJson.ok).toBe(false);
    expect(badJson.fallbackReason).toContain('unreadable');

    // `items` must be a list; a different shape falls back instead of being trusted.
    const unexpected = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ items: 'not-a-list' }) }] } }],
      })
    );
    const badShape = await extractQuotesWithGemini('We need a website.', {
      apiKey: 'k',
      fetchImpl: unexpected as unknown as typeof fetch,
    });
    expect(badShape.ok).toBe(false);
    expect(badShape.fallbackReason).toContain('unexpected shape');
  });
});

describe('Task 10 — configuration guardrails', () => {
  it('uses gemini-3.5-flash-lite in lib/gemini.ts, .env.example and README, with no temperature left', () => {
    const envExample = readFileSync('.env.example', 'utf8');
    expect(envExample).toContain('GEMINI_API_KEY=');
    expect(envExample).toContain('GEMINI_MODEL=gemini-3.5-flash-lite');
    expect(envExample).not.toContain('gemini-2.5-flash-lite');

    const gemini = readFileSync('lib/gemini.ts', 'utf8');
    expect(gemini).toContain("DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'");
    expect(gemini).not.toMatch(/temperature/);
    expect(gemini).not.toContain('NEXT_PUBLIC_');

    const readme = readFileSync('README.md', 'utf8');
    expect(readme).toContain('gemini-3.5-flash-lite');
    expect(readme).not.toContain('gemini-2.5-flash-lite');
    expect(readme).not.toMatch(/default model `gemini-2\.5/);
  });

  it('never exposes a Gemini key through a NEXT_PUBLIC_ variable in app, lib or components', () => {
    const files = [...walk('app'), ...walk('lib'), ...walk('components')];
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      expect(content, file).not.toMatch(/NEXT_PUBLIC_/);
    }
    // The key is only read in the server-side adapter.
    const readers = files.filter((file) => readFileSync(file, 'utf8').includes('GEMINI_API_KEY'));
    expect(readers.map((f) => f.replace(/\\/g, '/'))).toEqual([
      'app/api/health/route.ts',
      'lib/gemini.ts',
    ]);
  });
});

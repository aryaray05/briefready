import { expect, test } from '@playwright/test';

// Burst test: runs against the local production server (started by Playwright).
// When E2E_BASE_URL points at a shared live deployment, skip it so a tunnel or
// proxy that rewrites X-Forwarded-For cannot exhaust the allowance for other tests.
test.skip(Boolean(process.env.E2E_BASE_URL), 'Rate-limit burst test runs against the local server only');

const CLEAR_STORE =
  'We need a 6-page online store for our coffee brand by 15 March 2027 with a budget of $4,500. It needs product pages, a cart and checkout, and online payments.';

test('POST /api/analyze allows 20 requests per minute per IP, then returns a friendly 429', async ({
  request,
}) => {
  const headers = { 'x-forwarded-for': '203.0.113.77' };
  for (let i = 0; i < 20; i++) {
    const res = await request.post('/api/analyze', { headers, data: { text: CLEAR_STORE } });
    expect(res.status()).toBe(200);
    expect(res.headers()['x-ratelimit-limit']).toBe('20');
    expect(res.headers()['x-ratelimit-remaining']).toBe(String(19 - i));
  }

  const blocked = await request.post('/api/analyze', { headers, data: { text: CLEAR_STORE } });
  expect(blocked.status()).toBe(429);
  expect(blocked.headers()['cache-control']).toContain('no-store');
  expect(Number(blocked.headers()['retry-after'])).toBeGreaterThanOrEqual(1);
  expect(Number(blocked.headers()['retry-after'])).toBeLessThanOrEqual(60);
  expect(blocked.headers()['x-ratelimit-remaining']).toBe('0');
  const body = (await blocked.json()) as { error: { code: string; message: string } };
  expect(body.error.code).toBe('RATE_LIMITED');
  expect(body.error.message).toMatch(/limit of 20 analyses per minute/i);
  expect(body.error.message).toMatch(/wait \d+ seconds? and try again/i);

  // Another IP still has its own full allowance.
  const other = await request.post('/api/analyze', {
    headers: { 'x-forwarded-for': '203.0.113.88' },
    data: { text: CLEAR_STORE },
  });
  expect(other.status()).toBe(200);

  // Invalid requests are validated first and do not get a 429 instead of the validation message.
  const invalid = await request.post('/api/analyze', {
    headers,
    data: { text: 'short' },
  });
  expect(invalid.status()).toBe(400);
  expect((await invalid.json()).error.message).toContain('at least 10 characters');
});

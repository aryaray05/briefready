import { describe, expect, it } from 'vitest';
import {
  ANALYZE_RATE_LIMIT,
  ANALYZE_RATE_WINDOW_MS,
  RateLimiter,
  clientIpFromHeaders,
} from '../lib/rate-limit';

describe('Task 10 — analyze rate limiter', () => {
  it('defaults to 20 requests per minute', () => {
    expect(ANALYZE_RATE_LIMIT).toBe(20);
    expect(ANALYZE_RATE_WINDOW_MS).toBe(60_000);
  });

  it('allows 20 requests from one IP, counts down remaining, then blocks the 21st with a retry delay', () => {
    const limiter = new RateLimiter(20, 60_000);
    const t0 = 1_000_000;
    for (let i = 0; i < 20; i++) {
      const decision = limiter.check('1.2.3.4', t0 + i * 100);
      expect(decision.allowed).toBe(true);
      expect(decision.limit).toBe(20);
      expect(decision.remaining).toBe(19 - i);
      expect(decision.retryAfterSeconds).toBe(0);
    }
    const blocked = limiter.check('1.2.3.4', t0 + 3_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(57);
  });

  it('starts a fresh window once the minute has passed', () => {
    const limiter = new RateLimiter(20, 60_000);
    const t0 = 5_000_000;
    for (let i = 0; i < 20; i++) expect(limiter.check('ip', t0).allowed).toBe(true);
    expect(limiter.check('ip', t0 + 59_999).allowed).toBe(false);
    const fresh = limiter.check('ip', t0 + 60_000);
    expect(fresh.allowed).toBe(true);
    expect(fresh.remaining).toBe(19);
  });

  it('keeps a separate allowance for each IP', () => {
    const limiter = new RateLimiter(2, 60_000);
    expect(limiter.check('a', 0).allowed).toBe(true);
    expect(limiter.check('a', 0).allowed).toBe(true);
    expect(limiter.check('a', 0).allowed).toBe(false);
    expect(limiter.check('b', 0).allowed).toBe(true);
    expect(limiter.check('b', 0).allowed).toBe(true);
    expect(limiter.check('b', 0).allowed).toBe(false);
  });

  it('never reports a retry delay below one second', () => {
    const limiter = new RateLimiter(1, 60_000);
    expect(limiter.check('ip', 0).allowed).toBe(true);
    const blocked = limiter.check('ip', 59_600);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(1);
  });

  it('prunes expired buckets so a long-running server does not grow forever', () => {
    const limiter = new RateLimiter(1, 1_000);
    limiter.check('old', 0);
    limiter.check('fresh', 5_000);
    expect(limiter.size).toBe(2);
    limiter.prune(5_000);
    expect(limiter.size).toBe(1);
    expect(limiter.check('old', 5_000).allowed).toBe(true);
  });
});

describe('Task 10 — client IP from request headers', () => {
  it('uses the first x-forwarded-for address, then x-real-ip, then local', () => {
    expect(clientIpFromHeaders(new Headers({ 'x-forwarded-for': '203.0.113.5, 10.0.0.1' }))).toBe('203.0.113.5');
    expect(clientIpFromHeaders(new Headers({ 'x-forwarded-for': ' 198.51.100.7 ' }))).toBe('198.51.100.7');
    expect(clientIpFromHeaders(new Headers({ 'x-real-ip': '198.51.100.9' }))).toBe('198.51.100.9');
    expect(clientIpFromHeaders(new Headers())).toBe('local');
    expect(clientIpFromHeaders(new Headers({ 'x-forwarded-for': '  ,  ' }))).toBe('local');
  });
});

/**
 * Tiny in-memory fixed-window rate limiter for the analyze endpoint.
 * Per server process: on serverless/multi-instance hosting each instance keeps its own
 * counters, which is fine for a friendly abuse guard but not for strict billing limits.
 */
export const ANALYZE_RATE_LIMIT = 20;
export const ANALYZE_RATE_WINDOW_MS = 60_000;

const PRUNE_THRESHOLD = 1_000;

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  /** Requests left in the current window after this one (0 when blocked). */
  remaining: number;
  /** Whole seconds until the window resets; 0 when allowed. */
  retryAfterSeconds: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly limit: number = ANALYZE_RATE_LIMIT,
    private readonly windowMs: number = ANALYZE_RATE_WINDOW_MS
  ) {}

  get size(): number {
    return this.buckets.size;
  }

  /** Drop buckets whose window has already ended. */
  prune(now: number = Date.now()): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }

  check(key: string, now: number = Date.now()): RateLimitDecision {
    if (this.buckets.size >= PRUNE_THRESHOLD) this.prune(now);

    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
    }

    if (bucket.count >= this.limit) {
      return {
        allowed: false,
        limit: this.limit,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    }

    bucket.count += 1;
    return {
      allowed: true,
      limit: this.limit,
      remaining: Math.max(0, this.limit - bucket.count),
      retryAfterSeconds: 0,
    };
  }
}

/** Best-effort client IP: first X-Forwarded-For hop, then X-Real-IP, then "local". */
export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const real = headers.get('x-real-ip')?.trim();
  if (real) return real;
  return 'local';
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const ipMap = new Map<string, RateLimitEntry>();

// Periodic cleanup of expired rate limit windows
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of ipMap.entries()) {
      if (entry.resetAt < now) ipMap.delete(key);
    }
  }, 5 * 60 * 1000);
}

/**
 * In-memory sliding window rate limiter for Serverless Edge/Node APIs.
 * Prevents brute-force attacks, credential stuffing, and bot spam.
 */
export function checkRateLimit(
  key: string,
  limit = 20,
  windowSeconds = 60
): { allowed: boolean; remaining: number; resetInSec: number } {
  const now = Date.now();
  const entry = ipMap.get(key);

  if (!entry || entry.resetAt < now) {
    ipMap.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { allowed: true, remaining: limit - 1, resetInSec: windowSeconds };
  }

  if (entry.count >= limit) {
    return { allowed: false, remaining: 0, resetInSec: Math.ceil((entry.resetAt - now) / 1000) };
  }

  entry.count += 1;
  return { allowed: true, remaining: limit - entry.count, resetInSec: Math.ceil((entry.resetAt - now) / 1000) };
}

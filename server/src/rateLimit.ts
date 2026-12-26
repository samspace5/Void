import type { Context, Next } from 'hono';
import { config } from './config.js';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function clientKey(c: Context): string {
  return (
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    c.req.header('x-real-ip') ||
    'local'
  );
}

export async function rateLimit(c: Context, next: Next): Promise<Response | void> {
  const now = Date.now();
  const key = clientKey(c);
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + config.rateLimitWindowMs });
    await next();
    return;
  }

  current.count += 1;
  if (current.count > config.rateLimitMax) {
    return c.json(
      { error: 'Too many requests. Wait a moment and try again.', code: 'rate_limited' },
      429,
    );
  }

  await next();
}

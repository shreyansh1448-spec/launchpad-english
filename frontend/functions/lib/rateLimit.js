// Lightweight fixed-window rate limiter (Hono middleware).
//
// Counters live in the Worker isolate's memory, so limits are per isolate
// rather than global - enough to stop a runaway script or a hammered admin
// button without adding a KV write to every request. For hard, global limits
// add a Cloudflare WAF rate-limiting rule on /api/* as well.
const buckets = new Map();
const MAX_KEYS = 5000;

function clientKey(c, scope) {
  const id = c.get('adminId') || c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || 'anon';
  return `${scope}:${id}`;
}

export function rateLimit({ scope, limit, windowMs = 60_000 }) {
  return async (c, next) => {
    const now = Date.now();
    const key = clientKey(c, scope);
    let entry = buckets.get(key);
    if (!entry || now - entry.start >= windowMs) {
      if (buckets.size >= MAX_KEYS) buckets.clear();
      entry = { start: now, count: 0 };
      buckets.set(key, entry);
    }
    entry.count += 1;
    c.header('X-RateLimit-Limit', String(limit));
    c.header('X-RateLimit-Remaining', String(Math.max(0, limit - entry.count)));
    if (entry.count > limit) {
      c.header('Retry-After', String(Math.ceil((entry.start + windowMs - now) / 1000)));
      return c.json({ error: 'Too many requests - please wait a moment and try again.' }, 429);
    }
    await next();
  };
}

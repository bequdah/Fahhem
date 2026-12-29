// Process-local rolling windows, keyed only by verified account IDs.
// In the key-free local preview all guest requests share one bucket.
export const ratePolicies = Object.freeze({
  request: { limit: 60, windowMs: 60_000, env: 'FAHHEM_RATE_REQUESTS_PER_MINUTE' },
  explain: { limit: 25, windowMs: 60_000, env: 'FAHHEM_RATE_EXPLAIN_PER_MINUTE' },
  questions: { limit: 10, windowMs: 60_000, env: 'FAHHEM_RATE_QUIZ_PER_MINUTE' },
  ask: { limit: 20, windowMs: 60_000, env: 'FAHHEM_RATE_ASK_PER_MINUTE' },
  exam: { limit: 3, windowMs: 300_000, env: 'FAHHEM_RATE_EXAM_PER_5_MINUTES' },
  audio: { limit: 5, windowMs: 300_000, env: 'FAHHEM_RATE_AUDIO_PER_5_MINUTES' },
});
export const studyModes = Object.keys(ratePolicies).filter(mode => mode !== 'request');
export class RateLimitError extends Error {
  constructor(retryAfterSeconds) {
    super('وصلت لعدد كبير من الطلبات خلال وقت قصير. استنى شوي وكمل دراستك.');
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
export function sendRateLimit(response, error) {
  response.set('Retry-After', String(error.retryAfterSeconds));
  response.set('Cache-Control', 'private, no-store');
  return response.status(429).json({
    error: error.message, code: 'FAHHEM_RATE_LIMIT', retryAfterSeconds: error.retryAfterSeconds,
  });
}
export function createRateLimiter({ env = process.env, now = () => performance.now(), maxBuckets = 5000 } = {}) {
  const policies = Object.fromEntries(Object.entries(ratePolicies).map(([mode, policy]) => {
    const config = env[policy.env]?.trim();
    const limit = config ? Number(config) : policy.limit;
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('Invalid ' + policy.env);
    return [mode, { ...policy, limit }];
  }));
  const buckets = new Map();
  let nextSweep = 0;
  function sweep(time) {
    for (const [key, bucket] of buckets) {
      if (time - bucket.hits.at(-1) >= bucket.windowMs) buckets.delete(key);
    }
    nextSweep = time + 60_000;
  }
  function consume(accountId, mode) {
    const policy = policies[mode];
    if (!policy) throw new Error('Unknown rate mode');
    const time = now();
    if (time >= nextSweep) sweep(time);
    const key = JSON.stringify([accountId || null, mode]);
    let bucket = buckets.get(key);
    if (!bucket) {
      if (buckets.size >= maxBuckets) sweep(time);
      // Refuse new buckets rather than evicting an active limit.
      if (buckets.size >= maxBuckets) throw new RateLimitError(60);
      bucket = { hits: [], windowMs: policy.windowMs };
      buckets.set(key, bucket);
    }
    while (bucket.hits.length && time - bucket.hits[0] >= policy.windowMs) bucket.hits.shift();
    if (bucket.hits.length >= policy.limit) {
      throw new RateLimitError(Math.max(1, Math.ceil((bucket.hits[0] + policy.windowMs - time) / 1000)));
    }
    bucket.hits.push(time);
  }
  return { consume };
}

export function studyRequestLimit(limiter) {
  return (request, response, next) => {
    // Match the Express study routes, including optional trailing slash/case.
    if (request.method !== 'POST' || !studyModes.includes(request.path.replace(/^\//, '').replace(/\/$/, '').toLowerCase())) return next();
    try { limiter.consume(request.accountId, 'request'); }
    catch (error) {
      if (error instanceof RateLimitError) return sendRateLimit(response, error);
      return next(error);
    }
    next();
  };
}

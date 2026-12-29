import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { createRateLimiter, RateLimitError, ratePolicies, studyRequestLimit } from '../services/rateLimit.js';
import { createStudyRouter } from '../routes/study.js';
import { requireAccount } from '../services/auth.js';
import { askSlide, buildExam } from '../services/aiService.js';
import { buildAudio } from '../services/audioService.js';
import { getOrCreateStudy } from '../services/studyCache.js';

const alice = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const bob = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const image = 'data:image/png;base64,iVBORw0KGgo=';
const explanation = { title: 'TCP', overview: 'TCP شرح', sections: [{ heading: 'TCP', bullets: [{ english: 'TCP', explanation: 'شرح' }] }] };
const realFetch = globalThis.fetch;

test('default rolling limits and retry time apply independently to all six scopes', () => {
  for (const [mode, policy] of Object.entries(ratePolicies)) {
    let time = 0;
    const limiter = createRateLimiter({ env: {}, now: () => time });
    for (let i = 0; i < policy.limit; i++) limiter.consume(alice, mode);
    assert.throws(() => limiter.consume(alice, mode), { retryAfterSeconds: policy.windowMs / 1000 });
    limiter.consume(bob, mode);
    time = policy.windowMs - 1;
    assert.throws(() => limiter.consume(alice, mode), { retryAfterSeconds: 1 });
    time++;
    limiter.consume(alice, mode);
  }
});

test('rate configuration is bounded, modes independent, guest shared, active buckets not evicted', () => {
  let time = 0;
  const limiter = createRateLimiter({ env: { FAHHEM_RATE_EXPLAIN_PER_MINUTE: '1' }, now: () => time, maxBuckets: 2 });
  limiter.consume(null, 'explain');
  assert.throws(() => limiter.consume(undefined, 'explain'), RateLimitError);
  limiter.consume(alice, 'ask');
  assert.throws(() => limiter.consume(bob, 'explain'), RateLimitError);
  time = 60_000;
  limiter.consume(bob, 'explain');
  for (const value of ['0','-1','Infinity','1.2','1001','no']) {
    assert.throws(() => createRateLimiter({ env: { FAHHEM_RATE_EXPLAIN_PER_MINUTE: value } }));
  }
});

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fahhem-rate-test-'));
  const env = { FAHHEM_CACHE_DIR: dir, FAHHEM_CACHE_BACKEND: 'local', GEMINI_API_KEY: 'test-only' };
  const prior = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  Object.assign(process.env, env);
  t.after(async () => {
    for (const [k, value] of Object.entries(prior)) if (value === undefined) delete process.env[k]; else process.env[k] = value;
    await rm(dir, { recursive: true, force: true });
  });
}

test('cache hits and coalesced waiters do not consume generation quota; distinct miss does', async t => {
  await fixture(t);
  const limiter = createRateLimiter({ env: { FAHHEM_RATE_EXPLAIN_PER_MINUTE: '1' } });
  let calls = 0;
  const options = (ownerId, key = 'a'.repeat(64)) => ({
    key, ownerId, mode: 'explain', validate: data => data,
    beforeGenerate: () => limiter.consume(ownerId, 'explain'),
    generate: async () => { calls++; await new Promise(r => setTimeout(r, 50)); return { answer: 'ok' }; },
  });
  const results = await Promise.all([getOrCreateStudy(options(alice)), getOrCreateStudy(options(alice))]);
  assert.deepEqual(results.map(result => result.cache).sort(), ['COALESCED','MISS']);
  assert.equal(calls, 1);
  assert.equal((await getOrCreateStudy(options(alice))).cache, 'HIT');
  await assert.rejects(getOrCreateStudy(options(alice, 'b'.repeat(64))), RateLimitError);
  assert.equal((await getOrCreateStudy(options(bob))).cache, 'MISS');
  assert.equal(calls, 2);
});

test('valid ask, exam and audio requests reserve before any provider call; invalid input does not', async t => {
  await fixture(t);
  const mock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected provider request'); });
  const deny = () => { throw new RateLimitError(10); };
  await assert.rejects(askSlide({ image, question: 'why?' }, undefined, deny), RateLimitError);
  await assert.rejects(buildExam({ count: 5, difficulty: 'easy', range: { start: 1, end: 1 }, slides: [{ number: 1, image }] }, undefined, alice, deny), RateLimitError);
  await assert.rejects(buildAudio({ explanation }, undefined, alice, deny), RateLimitError);
  for (const invalid of [
    () => askSlide({}, undefined, deny),
    () => buildExam({}, undefined, alice, deny),
    () => buildAudio({}, undefined, alice, deny),
  ]) await assert.rejects(invalid(), { status: 400 });
  assert.equal(mock.mock.callCount(), 0);
});

test('HTTP: authentication precedes limits; miss, cache hit, quota 429 and separate account', async t => {
  await fixture(t);
  const limiter = createRateLimiter({ env: { FAHHEM_RATE_EXPLAIN_PER_MINUTE: '1', FAHHEM_RATE_REQUESTS_PER_MINUTE: '4' } });
  const app = express();
  app.use('/api', requireAccount({ required: true, url: 'https://example.test', key: 'test-only' }, async (_url, options) => {
    const id = options.headers.Authorization === 'Bearer alice' ? alice : options.headers.Authorization === 'Bearer bob' ? bob : null;
    return id ? Response.json({ id, role: 'authenticated' }) : new Response(null, { status: 401 });
  }));
  app.use('/api', studyRequestLimit(limiter));
  app.use(express.json());
  app.use('/api', createStudyRouter(limiter));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const mock = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(explanation) }] } }] }),
  }));
  const post = (token, body, mode = 'explain') => realFetch(`http://127.0.0.1:${server.address().port}/api/${mode}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body),
  });
  assert.equal((await post(null, { image })).status, 401);
  assert.equal((await post('alice', {})).status, 400);
  assert.equal((await post('alice', { image })).headers.get('X-Fahhem-Cache'), 'MISS');
  assert.equal((await post('alice', { image })).headers.get('X-Fahhem-Cache'), 'HIT');
  const blocked = await post('alice', { image: 'data:image/png;base64,AAAA' });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('cache-control'), 'private, no-store');
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  assert.equal((await blocked.json()).code, 'FAHHEM_RATE_LIMIT');
  // The raw cap applies across study endpoints, including invalid input and hits.
  assert.equal((await post('alice', { image }, 'QUESTIONS/')).status, 429);
  assert.equal((await post('bob', { image })).status, 200);
  assert.equal(mock.mock.callCount(), 2);
});

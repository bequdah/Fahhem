import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cloudCacheSettings } from '../services/cloudStudyCache.js';
import { getOrCreateStudy } from '../services/studyCache.js';

const alice = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const bob = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const key = 'a'.repeat(64);
const fakeEnv = {
  FAHHEM_CACHE_BACKEND: 'supabase',
  SUPABASE_URL: 'https://fahhem-test.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'test-publishable',
  SUPABASE_CACHE_SECRET_KEY: 'sb_secret_test_only',
};

test('cloud cache config is opt-in and rejects insecure or incomplete settings', () => {
  assert.equal(cloudCacheSettings({}), null);
  assert.equal(cloudCacheSettings({ FAHHEM_CACHE_BACKEND: 'local' }), null);
  assert.throws(() => cloudCacheSettings({ FAHHEM_CACHE_BACKEND: 'typo' }));
  assert.throws(() => cloudCacheSettings({ FAHHEM_CACHE_BACKEND: 'supabase' }));
  assert.throws(() => cloudCacheSettings({ ...fakeEnv, SUPABASE_CACHE_SECRET_KEY: 'sb_publishable_test' }));
  assert.throws(() => cloudCacheSettings({ ...fakeEnv, SUPABASE_URL: 'http://example.com' }));
  assert.throws(() => cloudCacheSettings({ ...fakeEnv, SUPABASE_URL: 'https://example.com/rest/v1' }));
  assert.deepEqual(cloudCacheSettings(fakeEnv), { url: fakeEnv.SUPABASE_URL, secret: fakeEnv.SUPABASE_CACHE_SECRET_KEY });
});

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fahhem-cloud-test-'));
  const settings = { ...fakeEnv, FAHHEM_CACHE_DIR: dir };
  const previous = Object.fromEntries(Object.keys(settings).map(k => [k, process.env[k]]));
  Object.assign(process.env, settings);
  t.after(async () => {
    for (const [k, value] of Object.entries(previous)) if (value === undefined) delete process.env[k]; else process.env[k] = value;
    await rm(dir, { recursive: true, force: true });
  });
  const rows = new Map();
  const stats = { reads: 0, writes: 0, failRead: false, failWrite: false };
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    assert.equal(url.origin, fakeEnv.SUPABASE_URL);
    assert.equal(url.pathname, '/rest/v1/study_cache');
    assert.equal(options.headers.apikey, fakeEnv.SUPABASE_CACHE_SECRET_KEY);
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.redirect, 'error');
    if (options.method === 'POST') {
      stats.writes++;
      const row = JSON.parse(options.body);
      assert.ok([alice, bob].includes(row.user_id));
      assert.match(row.cache_key, /^[a-f0-9]{64}$/);
      assert.equal(url.searchParams.get('on_conflict'), 'user_id,cache_key');
      assert.ok(options.headers.Prefer.includes('resolution=merge-duplicates'));
      if (stats.failWrite) return new Response(null, { status: 503 });
      rows.set(row.user_id + ':' + row.cache_key, row);
      return new Response(null, { status: 201 });
    }
    stats.reads++;
    const owner = url.searchParams.get('user_id').slice(3);
    const hash = url.searchParams.get('cache_key').slice(3);
    const mode = url.searchParams.get('mode').slice(3);
    assert.ok([alice, bob].includes(owner));
    assert.equal(url.searchParams.get('select'), 'result');
    if (stats.failRead) return new Response(null, { status: 503 });
    const row = rows.get(owner + ':' + hash);
    return Response.json(row?.mode === mode ? [{ result: row.result }] : []);
  });
  return { rows, stats, dir };
}

function validate(data) {
  if (!data || typeof data.answer !== 'string') throw new Error('invalid result');
  return data;
}

test('cloud results are durable beyond the local cache instance and isolated by account', async t => {
  const { rows, stats, dir } = await fixture(t);
  let calls = 0;
  const options = ownerId => ({ key, ownerId, mode: 'explain', validate, generate: async () => ({ answer: String(++calls) }) });
  assert.deepEqual(await getOrCreateStudy(options(alice)), { data: { answer: '1' }, cache: 'MISS' });
  assert.deepEqual(await getOrCreateStudy(options(alice)), { data: { answer: '1' }, cache: 'HIT' });
  const fresh = await import('../services/studyCache.js?fresh-instance');
  assert.deepEqual(await fresh.getOrCreateStudy(options(alice)), { data: { answer: '1' }, cache: 'HIT' });
  assert.deepEqual(await fresh.getOrCreateStudy(options(bob)), { data: { answer: '2' }, cache: 'MISS' });
  assert.equal(rows.size, 2);
  assert.equal(stats.writes, 2);
  assert.deepEqual(await readdir(dir), []);
});

test('all supported modes persist independently; same-process concurrent generation coalesces', async t => {
  const { rows, stats } = await fixture(t);
  let generated = 0;
  const options = (mode, hash) => ({ key: hash, ownerId: alice, mode, validate, generate: async () => {
    generated++;
    await new Promise(resolve => setTimeout(resolve, 25));
    return { answer: mode };
  } });
  const requests = await Promise.all([getOrCreateStudy(options('explain', key)), getOrCreateStudy(options('explain', key))]);
  assert.deepEqual(new Set(requests.map(r => r.cache)), new Set(['MISS', 'COALESCED']));
  for (const [mode, hash] of [['questions', 'b'.repeat(64)], ['exam', 'c'.repeat(64)]]) {
    assert.equal((await getOrCreateStudy(options(mode, hash))).cache, 'MISS');
    assert.equal((await getOrCreateStudy(options(mode, hash))).cache, 'HIT');
  }
  assert.equal(generated, 3);
  assert.equal(stats.writes, 3);
  assert.equal(rows.size, 3);
});

test('invalid cached data is repaired; failed or aborted generations never persist', async t => {
  const { rows, stats } = await fixture(t);
  const options = { key, ownerId: alice, mode: 'questions', validate, generate: async () => ({ answer: 'valid' }) };
  await getOrCreateStudy(options);
  [...rows.values()][0].result = { invalid: true };
  assert.equal((await getOrCreateStudy(options)).cache, 'MISS');
  assert.deepEqual((await getOrCreateStudy(options)).data, { answer: 'valid' });
  const writes = stats.writes;
  await assert.rejects(getOrCreateStudy({ ...options, key: 'b'.repeat(64), generate: async () => { throw new Error('Gemini failed'); } }));
  await assert.rejects(getOrCreateStudy({ ...options, key: 'c'.repeat(64), generate: async () => ({ invalid: true }) }));
  const controller = new AbortController();
  await assert.rejects(getOrCreateStudy({ ...options, key: 'd'.repeat(64), signal: controller.signal, generate: async () => {
    controller.abort(); return { answer: 'cancelled' };
  } }));
  assert.equal(stats.writes, writes);
});

test('Supabase outage does not discard a valid Gemini response; unsuccessful write is not a hit', async t => {
  const { rows, stats } = await fixture(t);
  stats.failRead = true;
  stats.failWrite = true;
  const options = { key, ownerId: alice, mode: 'exam', validate, generate: async () => ({ answer: 'valid' }) };
  assert.deepEqual(await getOrCreateStudy(options), { data: { answer: 'valid' }, cache: 'MISS' });
  assert.equal(rows.size, 0);
  stats.failRead = false;
  stats.failWrite = false;
  assert.equal((await getOrCreateStudy(options)).cache, 'MISS');
  assert.equal((await getOrCreateStudy(options)).cache, 'HIT');
});

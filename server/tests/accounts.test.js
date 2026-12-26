import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { accountSettings, requireAccount } from '../services/auth.js';
import { getOrCreateStudy } from '../services/studyCache.js';

const alice = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const bob = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

test('production and partial configuration fail closed; development supports guest mode', () => {
  assert.equal(accountSettings({}).required, false);
  assert.throws(() => accountSettings({ NODE_ENV: 'production' }), /Supabase/);
  assert.throws(() => accountSettings({ SUPABASE_URL: 'https://example.supabase.co' }), /incomplete/);
  assert.throws(() => accountSettings({ REQUIRE_ACCOUNTS: 'true' }), /incomplete/);
  assert.throws(() => accountSettings({ NODE_ENV: 'production', SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'public' }), /CLIENT_ORIGINS/);
  const settings = accountSettings({ NODE_ENV: 'production', SUPABASE_URL: 'https://example.supabase.co/', SUPABASE_PUBLISHABLE_KEY: 'public', CLIENT_ORIGINS: 'https://fahhem.example, https://www.fahhem.example' });
  assert.equal(settings.required, true);
  assert.equal(settings.url, 'https://example.supabase.co');
  assert.deepEqual(settings.origins, ['https://fahhem.example', 'https://www.fahhem.example']);
});

test('AI requests require a verified bearer token, never a body-supplied account ID', async t => {
  const app = express();
  const settings = accountSettings({ SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'public' });
  let checks = 0;
  app.use(express.json());
  app.post('/study', requireAccount(settings, async (url, options) => {
    checks++;
    assert.equal(url, 'https://example.supabase.co/auth/v1/user');
    assert.equal(options.headers.apikey, 'public');
    const token = options.headers.Authorization;
    if (token === 'Bearer alice') return { ok: true, json: async () => ({ id: alice, role: 'authenticated' }) };
    if (token === 'Bearer bob') return { ok: true, json: async () => ({ id: bob, role: 'authenticated' }) };
    if (token === 'Bearer anonymous') return { ok: true, json: async () => ({ id: bob, role: 'authenticated', is_anonymous: true }) };
    if (token === 'Bearer unavailable') return { ok: false, status: 503 };
    return { ok: false, status: 401 };
  }), (req, res) => res.json({ id: req.accountId }));
  const server = app.listen(0);
  await once(server, 'listening');
  t.after(() => server.close());
  const request = token => fetch(`http://127.0.0.1:${server.address().port}/study`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ userId: bob }) });
  assert.equal((await request()).status, 401);
  assert.equal(checks, 0);
  assert.equal((await request('forged')).status, 401);
  assert.equal((await request('anonymous')).status, 401);
  assert.equal((await request('unavailable')).status, 503);
  assert.deepEqual(await (await request('alice')).json(), { id: alice });
  assert.deepEqual(await (await request('bob')).json(), { id: bob });
});

test('cache hits are private to the verified account and guest remains isolated', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fahhem-account-cache-'));
  const previous = process.env.FAHHEM_CACHE_DIR;
  process.env.FAHHEM_CACHE_DIR = dir;
  t.after(async () => {
    if (previous === undefined) delete process.env.FAHHEM_CACHE_DIR; else process.env.FAHHEM_CACHE_DIR = previous;
    await rm(dir, { recursive: true, force: true });
  });
  let generated = 0;
  const study = ownerId => getOrCreateStudy({
    key: 'a'.repeat(64), ownerId, mode: 'test',
    validate: data => data, generate: async () => ({ generated: ++generated }),
  });
  assert.equal((await study(alice)).cache, 'MISS');
  assert.equal((await study(alice)).cache, 'HIT');
  assert.equal((await study(bob)).cache, 'MISS');
  assert.equal((await study(bob)).cache, 'HIT');
  assert.equal((await study()).cache, 'MISS');
  assert.equal(generated, 3);
});

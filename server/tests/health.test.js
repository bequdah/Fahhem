import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

// Exercise the real Express entry point in an isolated production-like configuration.
// The OS selects an unused port; no live Gemini or Supabase requests are made.
test('API starts, reports health and rejects an unauthenticated study request', { timeout: 15000 }, async t => {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: new URL('../', import.meta.url),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: '0',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'test-only',
      REQUIRE_ACCOUNTS: 'true',
      CLIENT_ORIGINS: 'http://localhost:5173',
      FAHHEM_CACHE_BACKEND: 'local',
      SUPABASE_CACHE_SECRET_KEY: '',
      GEMINI_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      const closed = once(child, 'close');
      child.kill();
      await closed;
    }
  });

  let output = '';
  let startupTimer;
  const port = await new Promise((resolve, reject) => {
    startupTimer = setTimeout(() => reject(new Error('API did not start in time.')), 8000);
    child.once('error', reject);
    child.once('exit', code => reject(new Error(`API exited before startup (code ${code}). ${output}`)));
    child.stderr.on('data', chunk => { output += chunk; });
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/Fahhem API listening on http:\/\/localhost:(\d+)/);
      if (match && Number(match[1]) > 0) resolve(Number(match[1]));
    });
  }).finally(() => clearTimeout(startupTimer));

  const base = `http://127.0.0.1:${port}`;
  const health = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(3000) });
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { service: 'fahhem-api', status: 'ok', cacheBackend: 'local' });

  const unauthorized = await fetch(`${base}/api/explain`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(3000),
  });
  assert.equal(unauthorized.status, 401);
  assert.ok((await unauthorized.json()).error);
  for (const path of ['/api/admin/access', '/api/admin/explorer']) {
    const blocked = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(3000) });
    assert.equal(blocked.status, 401);
  }
});

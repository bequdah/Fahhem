import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildAudio, readWav, estimateStarts, validateAudio, validateScript } from '../services/audioService.js';

const explanation = { title: 'Motion', overview: 'Movement', sections: [{ heading: 'Joints', bullets: [{ english: 'Joints allow movement.', explanation: 'A joint changes position.' }] }] };
const sentences = ['Joints allow movement.', 'A joint changes position.'];
const alice = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const bob = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function makeWave() {
  const dataSize = 24000 * 2 * 4;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < 96000; i++) if (i < 43200 || i >= 52800) wav.writeInt16LE(i % 2 ? 1000 : -1000, 44+i*2);
  return wav;
}
const wav = makeWave();
const recording = wav.toString('base64');

test('validates script and real WAV structure; estimates ordered boundaries near silence', () => {
  assert.deepEqual(validateScript({ sentences }), sentences);
  assert.throws(() => validateScript({ sentences: ['Only one sentence.'] }));
  assert.throws(() => validateScript({ sentences: ['Hi', 'مرحبا'] }));
  const parsed = readWav(wav);
  assert.equal(parsed.duration, 4);
  const starts = estimateStarts(sentences, parsed);
  assert.ok(starts[1] > 1.7 && starts[1] < 2.3);
  assert.ok(validateAudio({ audio: recording, sentences, starts }));
  assert.equal(validateAudio({ audio: recording, sentences, starts: [0, 4] }), null);
  assert.equal(validateAudio({ audio: 'AAAA', sentences, starts }), null);
  assert.throws(() => readWav(wav.subarray(0, 50)));
});

async function fixture(t, { cloud = false, primaryFailure = false } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'fahhem-audio-'));
  const values = {
    FAHHEM_CACHE_DIR: directory, FAHHEM_CACHE_BACKEND: cloud ? 'supabase' : 'local',
    GEMINI_API_KEY: 'fake', GEMINI_ASK_MODEL: 'script-model', GEMINI_TTS_MODEL: 'primary',
    GEMINI_TTS_FALLBACK_MODEL: 'fallback', GEMINI_TTS_VOICE: 'Charon',
    SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'publishable',
    SUPABASE_CACHE_SECRET_KEY: 'sb_secret_test',
  };
  const old = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  Object.assign(process.env, values);
  t.after(async () => {
    for (const [key, value] of Object.entries(old)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
    await rm(directory, { recursive: true, force: true });
  });
  const calls = { script: 0, tts: [], read: 0, write: 0 };
  const objects = new Map();
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (url.hostname === 'generativelanguage.googleapis.com') {
      const body = JSON.parse(options.body);
      assert.equal(options.headers['x-goog-api-key'], 'fake');
      if (url.pathname.includes(':generateContent')) {
        calls.script++;
        assert.ok(url.pathname.includes('script-model'));
        const instruction = body.systemInstruction.parts[0].text;
        assert.match(instruction, /natural spoken English/);
        assert.match(instruction, /Preserve qualifications and uncertainty/);
        assert.match(instruction, /never add outside facts/);
        return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ sentences }) }] } }] });
      }
      assert.equal(url.pathname, '/v1beta/interactions');
      calls.tts.push(body.model);
      assert.equal(body.generation_config.speech_config[0].voice, 'Charon');
      assert.equal(body.input[0].content[0].text, sentences.join('\n'));
      if (primaryFailure && body.model === 'primary') return new Response(null, { status: 429 });
      return Response.json({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: recording }] }] });
    }
    assert.equal(url.hostname, 'example.supabase.co');
    assert.equal(options.headers.apikey, 'sb_secret_test');
    assert.equal(options.headers.Authorization, undefined);
    const match = url.pathname.match(/^\/storage\/v1\/object\/(?:authenticated\/)?fahhem-audio-cache\/([a-f0-9-]+)\/([a-f0-9]{64})\.json$/);
    assert.ok(match);
    const id = match[1] + '/' + match[2];
    if (options.method === 'POST') {
      calls.write++;
      objects.set(id, options.body);
      return Response.json({ Key: id });
    }
    calls.read++;
    return objects.has(id) ? new Response(objects.get(id)) : new Response(null, { status: 404 });
  });
  return { calls, objects };
}

test('local audio generation is one script and one recording, then a cache hit', async t => {
  const { calls } = await fixture(t);
  const a = await buildAudio({ explanation }, undefined, alice);
  const b = await buildAudio({ explanation }, undefined, alice);
  assert.equal(a.cache, 'MISS');
  assert.equal(b.cache, 'HIT');
  assert.deepEqual(a.data, b.data);
  assert.equal(calls.script, 1);
  assert.deepEqual(calls.tts, ['primary']);
});

test('cloud audio is cached privately by account; fallback only when primary fails', async t => {
  const { calls, objects } = await fixture(t, { cloud: true, primaryFailure: true });
  const a = await buildAudio({ explanation }, undefined, alice);
  assert.equal(a.data.model, 'fallback');
  const hit = await buildAudio({ explanation }, undefined, alice);
  assert.equal(hit.cache, 'HIT');
  assert.deepEqual(hit.data, a.data);
  const b = await buildAudio({ explanation, userId: alice }, undefined, bob);
  assert.equal(b.cache, 'MISS');
  assert.equal(objects.size, 2);
  assert.equal(calls.script, 2);
  assert.deepEqual(calls.tts, ['primary', 'fallback', 'primary', 'fallback']);
  assert.equal(calls.write, 2);
});

test('concurrent requests coalesce and malformed input consumes no quota', async t => {
  const { calls } = await fixture(t);
  await assert.rejects(buildAudio({}, undefined, alice), { status: 400 });
  const results = await Promise.all([buildAudio({ explanation }, undefined, alice), buildAudio({ explanation }, undefined, alice)]);
  assert.equal(calls.script, 1);
  assert.deepEqual(calls.tts, ['primary']);
  assert.deepEqual(results.map(r => r.cache).sort(), ['COALESCED', 'MISS']);
});

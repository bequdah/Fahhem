import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { generateStudy, studySlide, validateExplanation, validateQuestions } from '../services/aiService.js';
import studyRouter from '../routes/study.js';
import { studyCacheKey } from '../services/studyCache.js';

const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const explanation = { title: 'TCP', overview: 'فكرة عامة', sections: [{ heading: 'ACK', bullets: [{ english: 'ACK', explanation: 'تأكيد الاستلام' }] }] };
const questions = { questions: Array.from({ length: 3 }, (_, i) => ({ question: `Question ${i}`, options: ['A', 'B', 'C', 'D'], correctAnswer: i, explanation: 'السبب' })) };
const originalFetch = globalThis.fetch;

const otherImage = image.replace('YII=', 'YIM=');

async function tempCache(t) {
  const directory = await mkdtemp(join(tmpdir(), 'fahhem-cache-'));
  const previous = process.env.FAHHEM_CACHE_DIR;
  const key = process.env.GEMINI_API_KEY;
  process.env.FAHHEM_CACHE_DIR = directory;
  process.env.GEMINI_API_KEY = 'test-only';
  t.after(async () => {
    if (previous === undefined) delete process.env.FAHHEM_CACHE_DIR; else process.env.FAHHEM_CACHE_DIR = previous;
    if (key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = key;
    await rm(directory, { recursive: true, force: true });
  });
  return directory;
}

const mockResult = value => ({
  ok: true,
  json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(value) }] } }] }),
});


test('valid explanations and questions preserve the requested shapes', () => {
  assert.deepEqual(validateExplanation(explanation), explanation);
  assert.deepEqual(validateQuestions(questions), questions.questions);
});

test('invalid nested explanation and raw Markdown are rejected', () => {
  for (const value of [null, { ...explanation, sections: [{ heading: 'test', bullets: 'invalid' }] }, { ...explanation, overview: '### title' }, { ...explanation, overview: '**raw**' }]) {
    assert.throws(() => validateExplanation(value), { status: 502 });
  }
});

test('invalid counts, repeated options and wrong answer indexes are rejected', () => {
  assert.throws(() => validateQuestions({ questions: questions.questions.slice(0, 2) }), { status: 502 });
  for (const invalid of [{ options: ['A', 'B', 'C'] }, { options: ['A', 'a', 'C', 'D'] }, { correctAnswer: '0' }, { correctAnswer: 4 }, { explanation: '' }]) {
    assert.throws(() => validateQuestions({ questions: [{ ...questions.questions[0], ...invalid }, ...questions.questions.slice(1)] }), { status: 502 });
  }
});

test('both modes send image, text, schema and the configured model without key in URL', async t => {
  const priorKey = process.env.GEMINI_API_KEY;
  const priorModel = process.env.GEMINI_MODEL;
  process.env.GEMINI_API_KEY = 'test-only';
  process.env.GEMINI_MODEL = 'test-model';
  t.after(() => {
    if (priorKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = priorKey;
    if (priorModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = priorModel;
  });
  let mode = 'explain';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /test-model:generateContent$/);
    assert.equal(options.headers['x-goog-api-key'], 'test-only');
    assert.ok(!url.includes('test-only'));
    const request = JSON.parse(options.body);
    assert.equal(request.contents[0].parts[0].inline_data.mime_type, 'image/png');
    assert.ok(request.contents[0].parts[1].text.includes('TCP'));
    const instruction = request.systemInstruction.parts[0].text;
    assert.match(instruction, /Jordanian university student/);
    assert.match(instruction, /هسا، شو، ليش/);
    assert.match(instruction, /STYLE EXAMPLES/);
    assert.match(instruction, /all question and option text stays English/);
    assert.match(instruction, /never copy unrelated examples/);
    if (mode === 'explain') {
      assert.match(instruction, /STRICT SLIDE-ONLY SOURCE POLICY/);
      assert.match(instruction, /only source of academic content/);
      assert.match(instruction, /only when it agrees with the visible slide/);
      assert.match(instruction, /quote the relevant original wording faithfully/);
      assert.match(instruction, /Do not add an external definition, mechanism, example/);
      assert.match(instruction, /remove every unsupported detail/);
      assert.match(instruction, /rather than filling the gap/);
      assert.doesNotMatch(instruction, /A simple hypothetical may illustrate/);
      assert.doesNotMatch(instruction, /TCP provides reliable data transfer/);
    } else {
      assert.doesNotMatch(instruction, /STRICT SLIDE-ONLY SOURCE POLICY/);
    }
    assert.equal(request.generationConfig.responseMimeType, 'application/json');
    assert.equal(request.generationConfig.responseSchema.type, 'OBJECT');
    return { ok: true, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(mode === 'explain' ? explanation : questions) }] } }] }) };
  });
  assert.deepEqual(await generateStudy(mode, { text: 'TCP', image }), explanation);
  mode = 'questions';
  assert.deepEqual(await generateStudy(mode, { text: 'TCP', image }), questions.questions);
});

test('missing image and invalid data URL fail before provider calls', async () => {
  await assert.rejects(generateStudy('explain', { text: 'TCP' }), { status: 400 });
  await assert.rejects(generateStudy('questions', { image: 'data:image/svg+xml;base64,AAAA' }), { status: 400 });
});

test('bad JSON, empty output and truncation produce a controlled error', async t => {
  const key = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-only';
  t.after(() => { if (key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = key; });
  const mock = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '### raw' }] } }] }) }));
  await assert.rejects(generateStudy('explain', { image }), { status: 502 });
  mock.mock.mockImplementation(async () => ({ ok: true, json: async () => ({ candidates: [] }) }));
  await assert.rejects(generateStudy('questions', { image }), { status: 502 });
  mock.mock.mockImplementation(async () => ({ ok: true, json: async () => ({ candidates: [{ finishReason: 'MAX_TOKENS' }] }) }));
  await assert.rejects(generateStudy('explain', { image }), { status: 502 });
});

test('HTTP endpoints preserve response contracts and return controlled status', async t => {
  await tempCache(t);
  const app = express();
  app.use(express.json());
  app.use('/api', studyRouter);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  let reply = explanation;
  const mock = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(reply) }] } }] }),
  }));
  const post = (route, body) => originalFetch(`http://127.0.0.1:${server.address().port}/api/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let response = await post('explain', { image });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { explanation });
  assert.equal(response.headers.get('X-Fahhem-Cache'), 'MISS');
  response = await post('explain', { image, text: 'different OCR' });
  assert.equal(response.headers.get('X-Fahhem-Cache'), 'HIT');
  assert.deepEqual(await response.json(), { explanation });
  reply = questions;
  response = await post('questions', { image });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), questions);
  response = await post('questions', { text: 'no image' });
  assert.equal(response.status, 400);
  reply = { questions: [] };
  response = await post('questions', { image: otherImage });
  assert.equal(response.status, 502);
  mock.mock.mockImplementation(async () => ({ ok: false, status: 429 }));
  response = await post('explain', { image: otherImage });
  assert.equal(response.status, 429);
});


test('cache identity is sensitive to visual bytes, mode and prompt but not page number', () => {
  const input = { mode: 'explain', instruction: 'prompt v1', schema: { type: 'OBJECT' }, image: { mime_type: 'image/png', data: 'AAAA' } };
  const key = studyCacheKey(input);
  assert.equal(key, studyCacheKey({ ...input, page: 10 }));
  assert.notEqual(key, studyCacheKey({ ...input, mode: 'questions' }));
  assert.notEqual(key, studyCacheKey({ ...input, instruction: 'prompt v2' }));
  assert.notEqual(key, studyCacheKey({ ...input, image: { ...input.image, data: 'AAAB' } }));
});

test('identical slide uses saved result, modes are independent and cache survives process restart', async t => {
  const directory = await tempCache(t);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    const mode = JSON.parse(options.body).generationConfig.responseSchema.properties.questions ? 'questions' : 'explain';
    return mockResult(mode === 'questions' ? questions : explanation);
  });
  assert.deepEqual(await studySlide('explain', { image, text: 'first OCR' }), { data: explanation, cache: 'MISS' });
  assert.deepEqual(await studySlide('explain', { image, text: 'second OCR' }), { data: explanation, cache: 'HIT' });
  assert.equal(calls, 1);
  assert.deepEqual(await studySlide('questions', { image }), { data: questions.questions, cache: 'MISS' });
  assert.deepEqual(await studySlide('questions', { image }), { data: questions.questions, cache: 'HIT' });
  assert.equal(calls, 2);
  assert.equal((await studySlide('explain', { image: otherImage })).cache, 'MISS');
  assert.equal(calls, 3);
  const files = await readdir(directory);
  assert.equal(files.length, 3);
  for (const file of files) {
    const content = await readFile(join(directory, file), 'utf8');
    assert.ok(!content.includes(image));
    assert.ok(!content.includes('test-only'));
  }
  // A fresh process has no pending requests and cannot call Gemini without a key.
  const script = `import { studySlide } from ${JSON.stringify(new URL('../services/aiService.js', import.meta.url).href)};
    const result = await studySlide('explain', { image: ${JSON.stringify(image)} });
    console.log(JSON.stringify(result));`;
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8', env: { ...process.env, GEMINI_API_KEY: '' },
  });
  assert.deepEqual(JSON.parse(output.trim().split('\n').at(-1)), { data: explanation, cache: 'HIT' });
});

test('failed generations do not cache, corrupt cache is repaired on the next request', async t => {
  const directory = await tempCache(t);
  let calls = 0;
  const mock = t.mock.method(globalThis, 'fetch', async () => { calls++; return mockResult({ title: 'invalid' }); });
  await assert.rejects(studySlide('explain', { image }), { status: 502 });
  assert.equal((await readdir(directory)).length, 0);
  mock.mock.mockImplementation(async () => { calls++; return mockResult(explanation); });
  assert.equal((await studySlide('explain', { image })).cache, 'MISS');
  const [file] = await readdir(directory);
  await writeFile(join(directory, file), '{"data":{}');
  assert.deepEqual(await studySlide('explain', { image }), { data: explanation, cache: 'MISS' });
  assert.equal((await studySlide('explain', { image })).cache, 'HIT');
  assert.equal(calls, 3);
});

test('concurrent requests share one generation, including cancellation of one client', async t => {
  await tempCache(t);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    await delay(100, null, { signal: options.signal });
    return mockResult(explanation);
  });
  const controller = new AbortController();
  const first = studySlide('explain', { image }, controller.signal);
  const cancelled = assert.rejects(first, { name: 'AbortError' });
  const second = studySlide('explain', { image });
  await delay(35);
  controller.abort();
  await cancelled;
  const response = await second;
  assert.deepEqual(response.data, explanation);
  assert.equal(calls, 1);
  assert.equal((await studySlide('explain', { image })).cache, 'HIT');
});

test('closing every waiter cancels upstream and does not save an incomplete result', async t => {
  const directory = await tempCache(t);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    await delay(150, null, { signal: options.signal });
    return mockResult(explanation);
  });
  const controller = new AbortController();
  const result = studySlide('explain', { image }, controller.signal);
  const cancelled = assert.rejects(result, { name: 'AbortError' });
  while (calls === 0) await delay(5);
  controller.abort();
  await cancelled;
  await delay(20);
  assert.equal((await readdir(directory)).length, 0);
  assert.equal((await studySlide('explain', { image })).cache, 'MISS');
  assert.equal(calls, 2);
});

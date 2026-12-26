import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { generateStudy, validateExplanation, validateQuestions } from '../services/aiService.js';
import studyRouter from '../routes/study.js';

const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const explanation = { title: 'TCP', overview: 'فكرة عامة', sections: [{ heading: 'ACK', bullets: [{ english: 'ACK', explanation: 'تأكيد الاستلام' }] }] };
const questions = { questions: Array.from({ length: 3 }, (_, i) => ({ question: `Question ${i}`, options: ['A', 'B', 'C', 'D'], correctAnswer: i, explanation: 'السبب' })) };
const originalFetch = globalThis.fetch;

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
  const key = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-only';
  t.after(() => { if (key === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = key; });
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
  reply = questions;
  response = await post('questions', { image });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), questions);
  response = await post('questions', { text: 'no image' });
  assert.equal(response.status, 400);
  reply = { questions: [] };
  response = await post('questions', { image });
  assert.equal(response.status, 502);
  mock.mock.mockImplementation(async () => ({ ok: false, status: 429 }));
  response = await post('explain', { image });
  assert.equal(response.status, 429);
});

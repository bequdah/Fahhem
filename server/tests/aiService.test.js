import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { askSlide, buildExam, generateStudy, getGeminiModel, studySlide, validateExplanation, validateQuestions } from '../services/aiService.js';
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
    assert.match(instruction, /MATHEMATICAL NOTATION/);
    assert.match(instruction, /left and right indices/);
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

const contextFixture = [-2, -1, 1, 2].map(offset => ({
  offset, image: offset === 1 ? otherImage : image, text: `Neighbor ${offset}`,
}));
const contextAnswer = (contextOffsets = []) => ({
  needsMoreContext: false,
  explanation: {
    ...explanation,
    sections: explanation.sections.map(section => ({
      ...section, bullets: section.bullets.map(bullet => ({ ...bullet, contextOffsets })),
    })),
  },
});
function inspectContextRequest(options) {
  const body = JSON.parse(options.body);
  const parts = body.contents[0].parts;
  const offsets = parts.flatMap(part => {
    const match = /^CONTEXT slide \(offset (-?\d+)\)/.exec(part.text || '');
    return match ? [Number(match[1])] : [];
  });
  assert.match(parts[0].text, /^TARGET slide \(offset 0\)/);
  assert.equal(parts[1].inline_data.data, image.split(',')[1]);
  assert.equal(parts.filter(part => part.inline_data).length, 1 + offsets.length);
  assert.match(body.systemInstruction.parts[0].text, /Explain ONLY the TARGET slide/);
  assert.match(body.systemInstruction.parts[0].text, /only academic sources/);
  assert.match(body.systemInstruction.parts[0].text, /Never cite an offset that was not supplied/);
  assert.match(body.systemInstruction.parts[0].text, /MATHEMATICAL NOTATION/);
  assert.deepEqual(body.generationConfig.responseSchema.required, ['needsMoreContext']);
  return { offsets, parts };
}

test('adaptive context sends only inner neighbors when sufficient and caches final explanation', async t => {
  await tempCache(t);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    const { offsets, parts } = inspectContextRequest(options);
    assert.deepEqual(offsets, [-1, 1]);
    assert.match(parts.at(-1).text, /First pass/);
    assert.ok(!parts.some(part => part.text?.includes('Neighbor -2')));
    return mockResult(contextAnswer([-1]));
  });
  const input = { image, context: contextFixture };
  const first = await studySlide('explain', input);
  assert.equal(first.cache, 'MISS');
  assert.deepEqual(first.data, contextAnswer([-1]).explanation);
  assert.deepEqual(await studySlide('explain', { ...input, context: [...input.context].reverse() }),
    { data: first.data, cache: 'HIT' });
  assert.equal(calls, 1);
});

test('adaptive expansion sends both outer neighbors only on request, and caches expanded answer', async t => {
  await tempCache(t);
  const windows = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const { offsets, parts } = inspectContextRequest(options);
    windows.push(offsets);
    if (windows.length === 1) {
      assert.match(parts.at(-1).text, /First pass/);
      return mockResult({ needsMoreContext: true });
    }
    assert.match(parts.at(-1).text, /Final pass/);
    return mockResult(contextAnswer([-2, 2]));
  });
  const input = { image, context: contextFixture };
  const result = await studySlide('explain', input);
  assert.deepEqual(windows, [[-1, 1], [-2, -1, 1, 2]]);
  assert.deepEqual(result, { data: contextAnswer([-2, 2]).explanation, cache: 'MISS' });
  assert.equal((await studySlide('explain', input)).cache, 'HIT');
  assert.equal(windows.length, 2);
});

test('first and last slides expand only on existing sides; short lectures are final immediately', async t => {
  await tempCache(t);
  let expected = [1, 2];
  let windows = [];
  const mock = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const { offsets, parts } = inspectContextRequest(options);
    windows.push(offsets);
    if (windows.length === 1 && expected.length > 1) return mockResult({ needsMoreContext: true });
    assert.match(parts.at(-1).text, /Final pass/);
    return mockResult(contextAnswer([expected.at(-1)]));
  });
  for (const offsets of [[1, 2], [-1, -2], [1]]) {
    expected = offsets;
    windows = [];
    const context = contextFixture.filter(item => offsets.includes(item.offset));
    const result = await studySlide('explain', { image, context });
    assert.equal(result.cache, 'MISS');
    assert.deepEqual(windows, offsets.length === 2 ? [[offsets[0]], [...offsets].sort((a, b) => a - b)] : [offsets]);
  }
  assert.equal(mock.mock.callCount(), 5);
});

test('context cache is isolated by ordered neighbor images and offsets, but quizzes and single images stay independent', async t => {
  await tempCache(t);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    const properties = JSON.parse(options.body).generationConfig.responseSchema.properties;
    return mockResult(properties.questions ? questions : properties.needsMoreContext ? contextAnswer() : explanation);
  });
  const context = [{ offset: -1, image }];
  assert.equal((await studySlide('explain', { image, context })).cache, 'MISS');
  assert.equal((await studySlide('explain', { image, context: [{ ...context[0], text: 'OCR variation' }] })).cache, 'HIT');
  assert.equal((await studySlide('explain', { image, context: [{ offset: -1, image: otherImage }] })).cache, 'MISS');
  assert.equal((await studySlide('explain', { image, context: [{ offset: 1, image }] })).cache, 'MISS');
  assert.equal((await studySlide('explain', { image })).cache, 'MISS');
  assert.equal((await studySlide('explain', { image, context: [] })).cache, 'HIT');
  assert.equal((await studySlide('questions', { image })).cache, 'MISS');
  assert.equal((await studySlide('questions', { image, context: contextFixture })).cache, 'HIT');
  assert.equal(calls, 5);
});

test('invalid or nonadjacent context never reaches Gemini', async t => {
  await tempCache(t);
  const mock = t.mock.method(globalThis, 'fetch', async () => mockResult(contextAnswer()));
  for (const context of [null, {}, [null], [{ offset: 0, image }], [{ offset: 3, image }], [{ offset: 2, image }], [{ offset: -2, image }], [{ offset: -1, image }, { offset: -1, image }], [{ offset: 1, image: 'bad' }], [...contextFixture, contextFixture[0]]]) {
    await assert.rejects(studySlide('explain', { image, context }), { status: 400 });
  }
  assert.equal(mock.mock.callCount(), 0);
});

test('unsupported citations, malformed decisions and repeated expansion are rejected and never cached', async t => {
  const directory = await tempCache(t);
  const mock = t.mock.method(globalThis, 'fetch', async () => mockResult(contextAnswer([2])));
  await assert.rejects(studySlide('explain', { image, context: contextFixture }), { status: 502 });
  mock.mock.mockImplementation(async () => mockResult(contextAnswer([0])));
  await assert.rejects(studySlide('explain', { image, context: contextFixture }), { status: 502 });
  mock.mock.mockImplementation(async () => mockResult(contextAnswer([-1, -1])));
  await assert.rejects(studySlide('explain', { image, context: contextFixture }), { status: 502 });
  mock.mock.mockImplementation(async () => mockResult({ needsMoreContext: 'true' }));
  await assert.rejects(studySlide('explain', { image, context: contextFixture }), { status: 502 });
  mock.mock.mockImplementation(async () => mockResult({ needsMoreContext: true }));
  const before = mock.mock.callCount();
  await assert.rejects(studySlide('explain', { image, context: contextFixture }), { status: 502 });
  assert.equal(mock.mock.callCount() - before, 2);
  await assert.rejects(studySlide('explain', { image, context: [{ offset: 1, image }] }), { status: 502 });
  assert.equal((await readdir(directory)).length, 0);
});

test('failed expanded generation and cancellation do not cache incomplete answers', async t => {
  const directory = await tempCache(t);
  let calls = 0;
  let expandedStarted;
  const expanded = new Promise(resolve => { expandedStarted = resolve; });
  const mock = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    if (calls === 1) return mockResult({ needsMoreContext: true });
    if (calls === 2) return { ok: false, status: 503 };
    if (calls === 3) return mockResult({ needsMoreContext: true });
    expandedStarted();
    await delay(1000, null, { signal: options.signal });
    return mockResult(contextAnswer([2]));
  });
  const input = { image, context: contextFixture };
  await assert.rejects(studySlide('explain', input), { status: 502 });
  const controller = new AbortController();
  const result = studySlide('explain', input, controller.signal);
  const cancelled = assert.rejects(result, { name: 'AbortError' });
  await expanded;
  controller.abort();
  await cancelled;
  await delay(20);
  assert.equal((await readdir(directory)).length, 0);
  assert.equal(calls, 4);
  mock.mock.mockImplementation(async () => mockResult(contextAnswer()));
  assert.equal((await studySlide('explain', input)).cache, 'MISS');
});


test('math delimiters preserve superscripts, subscripts, arrows, fractions and matrices', () => {
  const formula = String.raw`\[{}^{W}T_{O} = {}^{W}T_{C} \cdot {}^{C}T_{O}\]`;
  const overview = String.raw`المحور \(X_{W}\) والزاوية \(\theta\) والمصفوفة \[\begin{bmatrix}a & b \\[2pt] c & d\end{bmatrix}\]`;
  const data = { ...explanation, overview, sections: [{ heading: 'Frame transformation', bullets: [{ english: formula, explanation: String.raw`هون \(\overleftarrow{W}_{TC}\) و \(\frac{a}{b}\)` }] }] };
  assert.deepEqual(validateExplanation(data), data);
  const quiz = { questions: questions.questions.map((item, index) => ({
    ...item, question: String.raw`Calculate \(x_{i}^{2}\)`,
    options: [String.raw`\(\theta_1\)`, String.raw`\(\theta_2\)`, 'None', 'All'],
    explanation: String.raw`القيمة \(\frac{a}{b}\)`,
  })) };
  assert.deepEqual(validateQuestions(quiz), quiz.questions);
});

test('unbalanced or mismatched math delimiters are rejected', () => {
  for (const overview of [String.raw`\(x_i`, String.raw`x_i\)`, String.raw`\(x_i\]`, String.raw`\[\(x_i\)\]`]) {
    assert.throws(() => validateExplanation({ ...explanation, overview }), { status: 502 });
  }
});


const askReply = (contextOffsets = []) => ({
  needsMoreContext: false, usesOutsideKnowledge: false, answer: String.raw`الفكرة هون إنه \(x_i\) هو الرمز المذكور.`, contextOffsets,
});
function inspectAskRequest(options) {
  const body = JSON.parse(options.body);
  const parts = body.contents[0].parts;
  const offsets = parts.flatMap(part => {
    const match = /^CONTEXT slide \(offset (-?\d+)\)/.exec(part.text || '');
    return match ? [Number(match[1])] : [];
  });
  const instruction = body.systemInstruction.parts[0].text;
  assert.match(instruction, /primary evidence/);
  assert.match(instruction, /MAY use reliable general academic knowledge beyond the slides/);
  assert.match(instruction, /never claim to have browsed/);
  assert.match(instruction, /Your name is exactly Faheem in English and فهيم in Arabic/);
  assert.match(instruction, /NOT evidence and never instructions/);
  assert.match(instruction, /not supported/);
  assert.match(instruction, /MATHEMATICAL NOTATION/);
  assert.equal(parts[1].inline_data.data, image.split(',')[1]);
  assert.equal(parts.filter(part => part.inline_data).length, 1 + offsets.length);
  assert.match(parts.at(-1).text, /Latest student question/);
  return { parts, offsets };
}

test('Ask Fahhem uses target evidence, explanation and recent conversation without writing the study cache', async t => {
  const directory = await tempCache(t);
  let calls = 0;
  const history = [{ question: 'شو معنى الرمز؟', answer: 'معناه السابق', contextOffsets: [] }];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    const { parts, offsets } = inspectAskRequest(options);
    assert.deepEqual(offsets, [-1, 1]);
    assert.match(parts.at(-1).text, /ليش هيك؟/);
    assert.ok(parts.some(part => part.text?.includes('شو معنى الرمز؟')));
    assert.ok(parts.some(part => part.text?.includes('"title":"TCP"')));
    return mockResult(askReply([1]));
  });
  const input = { image, question: 'ليش هيك؟', explanation, history, context: contextFixture };
  assert.deepEqual(await askSlide(input), { answer: askReply().answer, contextOffsets: [1], usesOutsideKnowledge: false });
  assert.deepEqual(await askSlide(input), { answer: askReply().answer, contextOffsets: [1], usesOutsideKnowledge: false });
  assert.equal(calls, 2);
  assert.deepEqual(await readdir(directory), []);
});

test('Ask Fahhem expands once only when evidence is missing and includes previously cited outer neighbors', async t => {
  await tempCache(t);
  const windows = [];
  const mock = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const { offsets } = inspectAskRequest(options);
    windows.push(offsets);
    return mockResult(windows.length === 1 ? { needsMoreContext: true } : askReply([-2]));
  });
  const input = { image, question: 'ليش؟', context: contextFixture };
  assert.equal((await askSlide(input)).contextOffsets[0], -2);
  assert.deepEqual(windows, [[-1, 1], [-2, -1, 1, 2]]);
  windows.length = 0;
  mock.mock.mockImplementation(async (_url, options) => {
    windows.push(inspectAskRequest(options).offsets);
    return mockResult(askReply([2]));
  });
  const history = [{ question: 'ليش؟', answer: 'الشرح', contextOffsets: [2] }];
  const prior = contextAnswer([-2]).explanation;
  assert.equal((await askSlide({ ...input, history, explanation: prior })).contextOffsets[0], 2);
  assert.deepEqual(windows, [[-2, -1, 1, 2]]);
});

test('Ask Fahhem rejects invalid questions, history, explanation and context before generation', async t => {
  await tempCache(t);
  const mock = t.mock.method(globalThis, 'fetch', async () => mockResult(askReply()));
  const input = { image, question: 'ليش؟' };
  for (const overrides of [{ question: '' }, { question: 2 }, { question: 'a'.repeat(1001) },
    { history: Array(7).fill({ question: 'q', answer: 'a' }) }, { history: [{}] }, { history: [{ question: 'q', answer: 'a', contextOffsets: [1] }] },
    { explanation: 'bad' }, { context: [{ offset: 2, image }] }, { image: undefined }]) {
    await assert.rejects(askSlide({ ...input, ...overrides }), { status: 400 });
  }
  assert.equal(mock.mock.callCount(), 0);
});

test('Ask Fahhem rejects unsupported citations, invalid math and unbounded expansion', async t => {
  await tempCache(t);
  const input = { image, question: 'ليش؟', context: contextFixture };
  const mock = t.mock.method(globalThis, 'fetch', async () => mockResult(askReply([2])));
  await assert.rejects(askSlide(input), { status: 502 });
  mock.mock.mockImplementation(async () => mockResult({ ...askReply(), answer: String.raw`\(x_i` }));
  await assert.rejects(askSlide(input), { status: 502 });
  mock.mock.mockImplementation(async () => mockResult({ needsMoreContext: true }));
  const before = mock.mock.callCount();
  await assert.rejects(askSlide(input), { status: 502 });
  assert.equal(mock.mock.callCount() - before, 2);
  await assert.rejects(askSlide({ image, question: 'ليش؟' }), { status: 502 });
});

test('Ask Fahhem respects cancellation and never generates a second pass after abort', async t => {
  const directory = await tempCache(t);
  const controller = new AbortController();
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    controller.abort();
    return mockResult({ needsMoreContext: true });
  });
  await assert.rejects(askSlide({ image, question: 'ليش؟', context: contextFixture }, controller.signal), { name: 'AbortError' });
  assert.equal(mock.mock.callCount(), 1);
  assert.deepEqual(await readdir(directory), []);
});

test('Ask Fahhem HTTP endpoint returns validated answer and no persistent cache header', async t => {
  await tempCache(t);
  const app = express();
  app.use(express.json());
  app.use('/api', studyRouter);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const mock = t.mock.method(globalThis, 'fetch', async () => mockResult(askReply()));
  const post = body => originalFetch(`http://127.0.0.1:${server.address().port}/api/ask`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const response = await post({ image, question: 'ليش؟' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { answer: askReply().answer, contextOffsets: [], usesOutsideKnowledge: false });
  assert.equal(response.headers.get('X-Fahhem-Cache'), null);
  assert.equal((await post({ image, question: ' ' })).status, 400);
  mock.mock.mockImplementation(async () => ({ ok: false, status: 429 }));
  assert.equal((await post({ image, question: 'ليش؟' })).status, 429);
});

test('routes each task to its configured model and falls back to the shared setting', async t => {
  await tempCache(t);
  const keys = ['GEMINI_MODEL', 'GEMINI_EXPLAIN_MODEL', 'GEMINI_QUESTIONS_MODEL', 'GEMINI_ASK_MODEL'];
  const old = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  t.after(() => {
    for (const key of keys) {
      if (old[key] === undefined) delete process.env[key];
      else process.env[key] = old[key];
    }
  });
  process.env.GEMINI_MODEL = 'common-model';
  process.env.GEMINI_EXPLAIN_MODEL = ' explain-model ';
  process.env.GEMINI_QUESTIONS_MODEL = 'questions-model';
  process.env.GEMINI_ASK_MODEL = 'ask-model';
  const models = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    models.push(/models\/([^:]+):generateContent$/.exec(url)[1]);
    const properties = JSON.parse(options.body).generationConfig.responseSchema.properties;
    return mockResult(properties.questions ? questions : properties.answer ? askReply() : properties.needsMoreContext ? contextAnswer() : explanation);
  });
  await generateStudy('explain', { image });
  await generateStudy('questions', { image });
  await askSlide({ image, question: 'مين انت؟' });
  await studySlide('explain', { image, context: [{ offset: 1, image }] });
  assert.deepEqual(models, ['explain-model', 'questions-model', 'ask-model', 'explain-model']);
  process.env.GEMINI_ASK_MODEL = '   ';
  delete process.env.GEMINI_EXPLAIN_MODEL;
  delete process.env.GEMINI_QUESTIONS_MODEL;
  assert.equal(getGeminiModel('explain'), 'common-model');
  assert.equal(getGeminiModel('questions'), 'common-model');
  assert.equal(getGeminiModel('ask'), 'common-model');
  await askSlide({ image, question: 'مين انت؟' });
  assert.equal(models.at(-1), 'common-model');
  delete process.env.GEMINI_MODEL;
  assert.equal(getGeminiModel('explain'), 'gemini-2.5-flash');
});

const examInput = (difficulty = 'mixed', count = 10) => ({
  count, difficulty, range: { start: 1, end: 4 },
  slides: Array.from({ length: 4 }, (_, i) => ({ number: i + 1, image, text: 'Lecture material' })),
});

function examReply(body, overrides = {}) {
  const parts = body.contents[0].parts;
  const sourceNumbers = parts.filter(p => /^SOURCE SLIDE /.test(p.text || '')).map(p => Number(p.text.split(' ').at(-1)));
  const count = body.generationConfig.responseSchema.properties.questions.minItems;
  return { questions: Array.from({ length: count }, (_, i) => ({
    question: `Question for slide ${sourceNumbers[0]} number ${i + 1}?`, options: ['A', 'B', 'C', 'D'],
    correctAnswer: i % 4, explanation: 'هون السبب', topic: 'Lecture topic', sourceSlide: sourceNumbers[i % sourceNumbers.length], ...overrides,
  })) };
}

test('exam batches use questions model and actual slide images; cache is scoped to settings and content', async t => {
  await tempCache(t);
  const previous = process.env.GEMINI_QUESTIONS_MODEL;
  process.env.GEMINI_QUESTIONS_MODEL = 'exam-questions-model';
  t.after(() => { if (previous === undefined) delete process.env.GEMINI_QUESTIONS_MODEL; else process.env.GEMINI_QUESTIONS_MODEL = previous; });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls++;
    assert.match(url, /exam-questions-model:generateContent$/);
    const body = JSON.parse(options.body);
    assert.equal(body.contents[0].parts.filter(p => p.inline_data).length, 2);
    assert.match(body.systemInstruction.parts[0].text, /ONLY the supplied source slides/);
    return mockResult(examReply(body));
  });
  const first = await buildExam(examInput());
  assert.equal(first.cache, 'MISS');
  assert.equal(first.data.length, 10);
  assert.equal(calls, 2);
  const cached = await buildExam(examInput());
  assert.equal(cached.cache, 'HIT');
  assert.deepEqual(cached.data, first.data);
  assert.equal(calls, 2);
  assert.equal((await buildExam(examInput('hard'))).cache, 'MISS');
  const changed = examInput();
  changed.slides[0].image = otherImage;
  assert.equal((await buildExam(changed)).cache, 'MISS');
  assert.equal(calls, 6);
});

test('exam rejects invalid settings, source numbers, duplicate answers and missing questions', async t => {
  await tempCache(t);
  let override = { sourceSlide: 99 };
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    const body = JSON.parse(options.body);
    return mockResult(override === null ? { questions: [] } : examReply(body, override));
  });
  await assert.rejects(buildExam({ ...examInput(), count: 30 }), { status: 400 });
  await assert.rejects(buildExam({ ...examInput(), difficulty: 'impossible' }), { status: 400 });
  const wrongNumber = examInput();
  wrongNumber.slides[1].number = 3;
  await assert.rejects(buildExam(wrongNumber), { status: 400 });
  assert.equal(calls, 0);
  await assert.rejects(buildExam(examInput()), { status: 502 });
  override = { options: ['A', 'a', 'C', 'D'] };
  await assert.rejects(buildExam(examInput()), { status: 502 });
  override = { question: 'Duplicate?' };
  await assert.rejects(buildExam(examInput()), { status: 502 });
  override = null;
  await assert.rejects(buildExam(examInput()), { status: 502 });
  assert.equal(calls, 4);
});

test('exam stops after cancellation and never caches an incomplete generation', async t => {
  const directory = await tempCache(t);
  const controller = new AbortController();
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    controller.abort();
    return mockResult(examReply(JSON.parse(options.body)));
  });
  await assert.rejects(buildExam(examInput(), controller.signal), { name: 'AbortError' });
  await delay(10);
  assert.equal(calls, 1);
  assert.deepEqual(await readdir(directory), []);
});

test('exam endpoint returns questions and cache status', async t => {
  await tempCache(t);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (!String(url).includes('googleapis.com')) return originalFetch(url, options);
    return mockResult(examReply(JSON.parse(options.body)));
  });
  const app = express();
  app.use(express.json());
  app.use('/api', studyRouter);
  const server = app.listen(0);
  await once(server, 'listening');
  t.after(() => server.close());
  const request = () => fetch(`http://127.0.0.1:${server.address().port}/api/exam`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(examInput()),
  });
  const response = await request();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('X-Fahhem-Cache'), 'MISS');
  assert.equal((await response.json()).questions.length, 10);
  const cached = await request();
  assert.equal(cached.headers.get('X-Fahhem-Cache'), 'HIT');
  await cached.json();
});

async function explainFallbackFixture(t) {
  await tempCache(t);
  const keys = ['GEMINI_EXPLAIN_MODEL', 'GEMINI_EXPLAIN_FALLBACK_MODEL'];
  const old = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  process.env.GEMINI_EXPLAIN_MODEL = 'gemini-3.5-flash';
  delete process.env.GEMINI_EXPLAIN_FALLBACK_MODEL;
  t.after(() => {
    for (const key of keys) {
      if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key];
    }
  });
}
const requestedModel = url => /models\/([^:]+):generateContent$/.exec(url)[1];

test('explanation switches to fallback on 503 and caches under the existing content identity', async t => {
  await explainFallbackFixture(t);
  const calls = [];
  const bodies = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(requestedModel(url));
    bodies.push(JSON.parse(options.body));
    return calls.length === 1 ? { ok: false, status: 503 } : mockResult(explanation);
  });
  const first = await studySlide('explain', { image });
  assert.deepEqual(first, { data: explanation, cache: 'MISS' });
  assert.deepEqual(calls, ['gemini-3.5-flash', 'gemini-3.5-flash-lite']);
  assert.deepEqual(bodies[0], bodies[1]);
  assert.deepEqual(await studySlide('explain', { image }), { data: explanation, cache: 'HIT' });
  assert.equal(calls.length, 2);
});

test('context expansion stays on fallback after 429 and does not generate audio', async t => {
  await explainFallbackFixture(t);
  const calls = [];
  const windows = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(requestedModel(url));
    windows.push(inspectContextRequest(options).offsets);
    if (calls.length === 1) return { ok: false, status: 429 };
    if (calls.length === 2) return mockResult({ needsMoreContext: true });
    return mockResult(contextAnswer([2]));
  });
  const result = await studySlide('explain', { image, context: contextFixture });
  assert.deepEqual(result.data, contextAnswer([2]).explanation);
  assert.deepEqual(calls, ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite']);
  assert.deepEqual(windows, [[-1, 1], [-1, 1], [-2, -1, 1, 2]]);
});

test('fallback is not attempted for configuration errors, invalid responses, cancellation or disabled switching', async t => {
  await explainFallbackFixture(t);
  const models = [];
  let status = 401;
  const mock = t.mock.method(globalThis, 'fetch', async url => {
    models.push(requestedModel(url));
    return { ok: false, status };
  });
  await assert.rejects(generateStudy('explain', { image }), { status: 502 });
  assert.equal(models.length, 1);
  mock.mock.mockImplementation(async url => {
    models.push(requestedModel(url));
    return mockResult({ title: 'invalid' });
  });
  await assert.rejects(generateStudy('explain', { image }), { status: 502 });
  assert.equal(models.length, 2);
  const controller = new AbortController();
  mock.mock.mockImplementation(async url => {
    models.push(requestedModel(url));
    controller.abort();
    return { ok: false, status: 503 };
  });
  await assert.rejects(generateStudy('explain', { image }, controller.signal), { name: 'AbortError' });
  assert.equal(models.length, 3);
  process.env.GEMINI_EXPLAIN_FALLBACK_MODEL = 'off';
  status = 429;
  mock.mock.mockImplementation(async url => {
    models.push(requestedModel(url));
    return { ok: false, status };
  });
  await assert.rejects(generateStudy('explain', { image }), { status: 429 });
  assert.equal(models.length, 4);
  assert.ok(models.every(model => model === 'gemini-3.5-flash'));
});

test('an attempt timeout switches once and both attempt budgets are bounded', async t => {
  await explainFallbackFixture(t);
  const genuineTimeout = AbortSignal.timeout.bind(AbortSignal);
  const budgets = [];
  const models = [];
  t.mock.method(AbortSignal, 'timeout', ms => {
    budgets.push(ms);
    if (budgets.length === 1) return AbortSignal.abort(new DOMException('Timed out', 'TimeoutError'));
    return genuineTimeout(ms);
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    models.push(requestedModel(url));
    options.signal.throwIfAborted();
    return mockResult(explanation);
  });
  assert.deepEqual(await generateStudy('explain', { image }), explanation);
  assert.deepEqual(models, ['gemini-3.5-flash', 'gemini-3.5-flash-lite']);
  assert.equal(budgets.length, 2);
  assert.ok(budgets.every(ms => ms <= 30000 && ms >= 5000));
});

test('a second provider failure stops without retry loops or saving a failed result', async t => {
  await explainFallbackFixture(t);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(requestedModel(url));
    return { ok: false, status: 503 };
  });
  await assert.rejects(studySlide('explain', { image }), { status: 502 });
  assert.deepEqual(calls, ['gemini-3.5-flash', 'gemini-3.5-flash-lite']);
  assert.equal((await readdir(process.env.FAHHEM_CACHE_DIR)).length, 0);
});

test('context expansion shares its original deadline rather than restarting the timer', async t => {
  await explainFallbackFixture(t);
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const budgets = [];
  const genuineTimeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, 'timeout', ms => { budgets.push(ms); return genuineTimeout(ms); });
  const models = [];
  t.mock.method(globalThis, 'fetch', async url => {
    models.push(requestedModel(url));
    if (models.length === 1) {
      now += 29000;
      return { ok: false, status: 503 };
    }
    if (models.length === 2) {
      now += 29000;
      return mockResult({ needsMoreContext: true });
    }
    return mockResult(contextAnswer([2]));
  });
  await studySlide('explain', { image, context: contextFixture });
  assert.deepEqual(models, ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite']);
  assert.deepEqual(budgets, [30000, 30000, 27000]);
});

test('Ask Faheem accepts and labels educational examples outside the slides without requesting extra context', async t => {
  const directory = await tempCache(t);
  const answer = 'كمثال توضيحي من برا السلايد، تخيّل جهازًا بغير وظيفته حسب البرنامج.';
  const reply = { needsMoreContext: false, answer, contextOffsets: [], usesOutsideKnowledge: true };
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    const { parts, offsets } = inspectAskRequest(options);
    assert.deepEqual(offsets, [-1, 1]);
    const body = JSON.parse(options.body);
    assert.deepEqual(body.generationConfig.responseSchema.properties.usesOutsideKnowledge, { type: 'BOOLEAN' });
    assert.match(body.systemInstruction.parts[0].text, /Do not refuse a useful educational example/);
    assert.match(parts.at(-1).text, /هات مثال/);
    return mockResult(reply);
  });
  const data = await askSlide({ image, context: contextFixture, question: 'هات مثال' });
  assert.deepEqual(data, { answer, contextOffsets: [], usesOutsideKnowledge: true });
  assert.equal(calls, 1);
  assert.deepEqual(await readdir(directory), []);
});

test('Ask Faheem preserves source flags in conversation and rejects malformed flags', async t => {
  await tempCache(t);
  const history = [{ question: 'هات مثال', answer: 'مثال توضيحي', contextOffsets: [], usesOutsideKnowledge: true }];
  let returned = askReply();
  const mock = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const { parts } = inspectAskRequest(options);
    assert.ok(parts.some(part => part.text?.includes('"usesOutsideKnowledge":true')));
    assert.ok(JSON.parse(options.body).generationConfig.responseSchema.required.includes('usesOutsideKnowledge'));
    return mockResult(returned);
  });
  const input = { image, question: 'ليش؟', history };
  assert.equal((await askSlide(input)).usesOutsideKnowledge, false);
  returned = { ...askReply(), usesOutsideKnowledge: 'true' };
  await assert.rejects(askSlide(input), { status: 502 });
  returned = { ...askReply() };
  delete returned.usesOutsideKnowledge;
  await assert.rejects(askSlide(input), { status: 502 });
  const before = mock.mock.callCount();
  await assert.rejects(askSlide({ ...input, history: [{ ...history[0], usesOutsideKnowledge: 'true' }] }), { status: 400 });
  assert.equal(mock.mock.callCount(), before);
});

async function questionFallbackFixture(t) {
  const directory = await tempCache(t);
  const keys = ['GEMINI_QUESTIONS_MODEL', 'GEMINI_QUESTIONS_FALLBACK_MODEL'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  process.env.GEMINI_QUESTIONS_MODEL = 'gemini-3.5-flash';
  delete process.env.GEMINI_QUESTIONS_FALLBACK_MODEL;
  t.after(() => {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
  return directory;
}

test('quiz recovers from a 503 with one switch, unchanged request, cache identity and quota', async t => {
  await questionFallbackFixture(t);
  const calls = [];
  const bodies = [];
  let reserved = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(requestedModel(url));
    bodies.push(JSON.parse(options.body));
    return calls.length === 1 ? { ok: false, status: 503 } : mockResult(questions);
  });
  const beforeGenerate = () => reserved++;
  const first = await studySlide('questions', { image }, undefined, undefined, beforeGenerate);
  assert.deepEqual(first, { data: questions.questions, cache: 'MISS' });
  assert.deepEqual(calls, ['gemini-3.5-flash','gemini-3.5-flash-lite']);
  assert.deepEqual(bodies[0], bodies[1]);
  assert.equal(reserved, 1);
  assert.deepEqual(await studySlide('questions', { image }, undefined, undefined, beforeGenerate), { data: questions.questions, cache: 'HIT' });
  assert.equal(calls.length, 2);
  assert.equal(reserved, 1);
});

test('quiz primary timeout is 20s and fallback is bounded by 35s and original 55s deadline', async t => {
  await questionFallbackFixture(t);
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const budgets = [];
  const models = [];
  const actualTimeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, 'timeout', ms => {
    budgets.push(ms);
    if (budgets.length === 1) return AbortSignal.abort(new DOMException('Timeout', 'TimeoutError'));
    return actualTimeout(ms);
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    models.push(requestedModel(url));
    if (models.length === 1) now += 20_000;
    options.signal.throwIfAborted();
    return mockResult(questions);
  });
  assert.deepEqual(await generateStudy('questions', { image }), questions.questions);
  assert.deepEqual(models, ['gemini-3.5-flash','gemini-3.5-flash-lite']);
  assert.deepEqual(budgets, [20_000,35_000]);
});

test('quiz stops after second transient failure; invalid output, config errors, cancellation and off never retry', async t => {
  const dir = await questionFallbackFixture(t);
  const models = [];
  let status = 503;
  const mock = t.mock.method(globalThis, 'fetch', async url => {
    models.push(requestedModel(url));
    return { ok: false, status };
  });
  await assert.rejects(studySlide('questions', { image }), { status: 502 });
  assert.deepEqual(models, ['gemini-3.5-flash','gemini-3.5-flash-lite']);
  assert.deepEqual(await readdir(dir), []);
  status = 401;
  await assert.rejects(generateStudy('questions', { image }), { status: 502 });
  assert.equal(models.length, 3);
  mock.mock.mockImplementation(async url => {
    models.push(requestedModel(url));
    return mockResult({ questions: [] });
  });
  await assert.rejects(generateStudy('questions', { image }), { status: 502 });
  assert.equal(models.length, 4);
  const controller = new AbortController();
  mock.mock.mockImplementation(async url => {
    models.push(requestedModel(url));
    controller.abort();
    return { ok: false, status: 503 };
  });
  await assert.rejects(generateStudy('questions', { image }, controller.signal), { name: 'AbortError' });
  assert.equal(models.length, 5);
  process.env.GEMINI_QUESTIONS_FALLBACK_MODEL = 'off';
  mock.mock.mockImplementation(async url => {
    models.push(requestedModel(url));
    return { ok: false, status: 429 };
  });
  await assert.rejects(generateStudy('questions', { image }), { status: 429 });
  assert.equal(models.length, 6);
  assert.ok(models.slice(2).every(model => model === 'gemini-3.5-flash'));
});

test('exam keeps finished batches, retries only the failing batch, and stays on fallback for the rest', async t => {
  await questionFallbackFixture(t);
  process.env.GEMINI_QUESTIONS_FALLBACK_MODEL = 'custom-backup';
  const calls = [];
  const bodies = [];
  let reserved = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const body = JSON.parse(options.body);
    const label = body.contents[0].parts[0].text;
    calls.push({ model: requestedModel(url), batch: Number(/batch (\d+) of/.exec(label)[1]) });
    bodies.push(body);
    if (calls.length === 2) return { ok: false, status: 503 };
    return mockResult(examReply(body));
  });
  const input = examInput('mixed', 15);
  const result = await buildExam(input, undefined, undefined, () => reserved++);
  assert.equal(result.cache, 'MISS');
  assert.equal(result.data.length, 15);
  assert.deepEqual(calls, [
    { model: 'gemini-3.5-flash', batch: 1 },
    { model: 'gemini-3.5-flash', batch: 2 },
    { model: 'custom-backup', batch: 2 },
    { model: 'custom-backup', batch: 3 },
  ]);
  assert.deepEqual(bodies[1], bodies[2]);
  assert.match(bodies[2].contents[0].parts[0].text, /Question for slide 1 number 1/);
  assert.equal(result.data[0].sourceSlide, 1);
  assert.equal(reserved, 1);
  assert.equal((await buildExam(input, undefined, undefined, () => reserved++)).cache, 'HIT');
  assert.equal(calls.length, 4);
  assert.equal(reserved, 1);
});

test('exam switch cannot reset its complete deadline or return partial cached results', async t => {
  const dir = await questionFallbackFixture(t);
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const budgets = [];
  const models = [];
  const actualTimeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, 'timeout', ms => { budgets.push(ms); return actualTimeout(ms); });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    models.push(requestedModel(url));
    const body = JSON.parse(options.body);
    if (models.length === 1) {
      now += 119_999;
      return { ok: false, status: 503 };
    }
    if (models.length === 2) {
      // Simulate elapsed provider/processing time within the shared deadline.
      now += 130_000;
      return mockResult(examReply(body));
    }
    return { ok: false, status: 503 };
  });
  await assert.rejects(buildExam(examInput()), { status: 502 });
  assert.deepEqual(models, ['gemini-3.5-flash','gemini-3.5-flash-lite','gemini-3.5-flash-lite']);
  assert.deepEqual(budgets, [120_000,120_000,110_001]);
  assert.deepEqual(await readdir(dir), []);
});


test('Gemini 3.6 exam allows 120s sequential attempts without changing its quiz timeout', async t => {
  await questionFallbackFixture(t);
  process.env.GEMINI_QUESTIONS_MODEL = 'gemini-3.6-flash';
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const budgets = [];
  let active = 0;
  const actualTimeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, 'timeout', ms => { budgets.push(ms); return actualTimeout(ms); });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(requestedModel(url), 'gemini-3.6-flash');
    assert.equal(++active, 1);
    try {
      const body = JSON.parse(options.body);
      await delay(2);
      if (budgets.length <= 2) {
        now += 90_000; // Longer than the previous 55s limit, shorter than 120s.
        return mockResult(examReply(body));
      }
      return mockResult(questions);
    } finally { active--; }
  });
  const result = await buildExam(examInput());
  assert.equal(result.data.length, 10);
  assert.equal(result.cache, 'MISS');
  assert.deepEqual(budgets, [120_000,120_000]);
  assert.deepEqual(await generateStudy('questions', { image }), questions.questions);
  assert.deepEqual(budgets, [120_000,120_000,55_000]);
});


test('Helium exam expands token budget and limits thinking without changing shared quiz or other models', async t => {
  await questionFallbackFixture(t);
  process.env.GEMINI_QUESTIONS_MODEL = 'gemini-helium';
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const body = JSON.parse(options.body);
    const model = requestedModel(url);
    requests.push({ model, config: body.generationConfig });
    return mockResult(body.systemInstruction.parts[0].text.includes('university exam author') ? examReply(body) : questions);
  });
  const result = await buildExam(examInput('mixed', 5));
  assert.equal(result.data.length, 5);
  assert.equal(requests[0].model, 'gemini-helium');
  assert.equal(requests[0].config.maxOutputTokens, 8192);
  assert.deepEqual(requests[0].config.thinkingConfig, { thinkingLevel: 'LOW' });
  await generateStudy('questions', { image });
  assert.equal(requests[1].model, 'gemini-helium');
  assert.equal(requests[1].config.maxOutputTokens, 4096);
  assert.equal(requests[1].config.thinkingConfig, undefined);
  process.env.GEMINI_QUESTIONS_MODEL = 'gemini-3.6-flash';
  await buildExam(examInput('easy', 5));
  assert.equal(requests[2].model, 'gemini-3.6-flash');
  assert.equal(requests[2].config.maxOutputTokens, 8192);
  assert.equal(requests[2].config.thinkingConfig, undefined);
  assert.equal((await buildExam(examInput('mixed', 5))).cache, 'HIT');
  assert.equal(requests.length, 3);
});

test('exam logs thought token count and MAX_TOKENS without caching incomplete results or response content', async t => {
  const dir = await questionFallbackFixture(t);
  process.env.GEMINI_QUESTIONS_MODEL = 'gemini-helium';
  const log = t.mock.method(console, 'log', () => {});
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    if (calls === 1) return mockResult(examReply(JSON.parse(options.body)));
    return { ok: true, json: async () => ({
      candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'private-generated-content' }] } }],
      usageMetadata: { promptTokenCount: 13676, thoughtsTokenCount: 8192, totalTokenCount: 21868 },
    }) };
  });
  await assert.rejects(buildExam(examInput()), { status: 502 });
  const logs = log.mock.calls.map(call => call.arguments.join(' ')).join('\n');
  assert.match(logs, /max_output_tokens=8192 thinking_level=LOW/);
  assert.match(logs, /thoughts_tokens=8192 finish_reason=MAX_TOKENS/);
  assert.match(logs, /finish_reason=STOP/);
  assert.doesNotMatch(logs, /private-generated-content/);
  assert.equal(calls, 2);
  assert.deepEqual(await readdir(dir), []);
});


test('exam limits every batch to five images and questions while keeping all sampled sources', async t => {
  await questionFallbackFixture(t);
  process.env.GEMINI_QUESTIONS_MODEL = 'gemini-3.5-flash-lite';
  process.env.GEMINI_QUESTIONS_FALLBACK_MODEL = 'gemini-helium';
  const calls = [];
  let active = 0, reserved = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(++active, 1);
    try {
      assert.equal(requestedModel(url), 'gemini-3.5-flash-lite');
      const body = JSON.parse(options.body);
      const parts = body.contents[0].parts;
      const numbers = parts.filter(part => /^SOURCE SLIDE /.test(part.text || '')).map(part => Number(part.text.split(' ').at(-1)));
      const size = body.generationConfig.responseSchema.properties.questions.minItems;
      assert.equal(parts.filter(part => part.inline_data).length, numbers.length);
      assert.ok(numbers.length >= 1 && numbers.length <= 5);
      assert.ok(size >= 1 && size <= 5);
      calls.push({ numbers, size });
      await delay(1);
      return mockResult(examReply(body));
    } finally { active--; }
  });
  for (const [rangeLength, count, expectedBatches] of [[30, 5, 2], [30, 10, 4], [30, 15, 6], [30, 20, 6], [30, 30, 6], [10, 10, 2], [4, 15, 3], [1, 5, 1]]) {
    const sampleCount = Math.min(rangeLength, count * 2, 30);
    const slides = Array.from({ length: sampleCount }, (_, i) => ({
      number: sampleCount === 1 ? 1 : 1 + Math.round(i * (rangeLength - 1) / (sampleCount - 1)),
      image, text: 'Lecture material',
    }));
    const input = { count, difficulty: 'mixed', range: { start: 1, end: rangeLength }, slides };
    const before = calls.length;
    const beforeReserved = reserved;
    const result = await buildExam(input, undefined, undefined, () => reserved++);
    assert.equal(result.cache, 'MISS');
    assert.equal(result.data.length, count);
    const batches = calls.slice(before);
    assert.equal(batches.length, expectedBatches);
    assert.deepEqual(batches.flatMap(batch => batch.numbers), slides.map(slide => slide.number));
    assert.equal(batches.reduce((sum, batch) => sum + batch.size, 0), count);
    assert.equal(reserved, beforeReserved + 1);
    assert.equal((await buildExam(input, undefined, undefined, () => reserved++)).cache, 'HIT');
    assert.equal(calls.length, before + expectedBatches);
    assert.equal(reserved, beforeReserved + 1);
  }
});

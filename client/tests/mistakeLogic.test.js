import test from 'node:test';
import assert from 'node:assert/strict';
import { fingerprintFile, makeAttempt, retryAttempt, filterMistakes } from '../src/services/mistakeLogic.js';
const file = { fingerprint: 'a'.repeat(64), name: 'Robotics.pdf' };
const q = { question: 'What is autonomy?', options: ['A', 'B', 'C', 'D'], correctAnswer: 1, explanation: 'Explanation.' };

test('identical file bytes hash identically even after renaming; different bytes do not', async () => {
  const a = await fingerprintFile(new File(['same'], 'first.pdf'));
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, await fingerprintFile(new File(['same'], 'renamed.pdf')));
  assert.notEqual(a, await fingerprintFile(new File(['different'], 'first.pdf')));
});
test('same question and shuffled choices deduplicate across quiz and exam', async () => {
  const a = await makeAttempt(file, q, 4, 0, 'quiz');
  const b = await makeAttempt(file, { ...q, question: '  What is   autonomy? ', options: ['D','C','B','A'], correctAnswer: 2 }, 4, 3, 'exam');
  assert.equal(a.question_hash, b.question_hash);
  assert.notEqual(a.event_id, b.event_id);
  assert.equal(b.selected_answer, 3);
  assert.equal(b.correct_answer, 2);
});
test('question identity distinguishes slides, files, changed correct answers and case-sensitive notation', async () => {
  const a = await makeAttempt(file, q, 4, 0, 'quiz');
  const variants = [
    await makeAttempt(file, q, 5, 0, 'quiz'),
    await makeAttempt({ ...file, fingerprint: 'b'.repeat(64) }, q, 4, 0, 'quiz'),
    await makeAttempt(file, { ...q, correctAnswer: 0 }, 4, 0, 'quiz'),
    await makeAttempt(file, { ...q, options: ['a','B','C','D'] }, 4, 0, 'quiz'),
  ];
  for (const item of variants) assert.notEqual(a.question_hash, item.question_hash);
});
test('unanswered exam questions are distinctly represented by null', async () => {
  const a = await makeAttempt(file, q, 4, undefined, 'exam');
  assert.equal(a.selected_answer, null);
  assert.equal(a.source, 'exam');
});
test('practice retains question identity and stored answer mapping', async () => {
  const a = await makeAttempt(file, q, 4, 0, 'quiz');
  const retry = retryAttempt(a, 1, 'event');
  assert.equal(retry.question_hash, a.question_hash);
  assert.equal(retry.selected_answer, retry.correct_answer);
  assert.equal(retry.source, 'practice');
  assert.equal(retry.event_id, 'event');
  assert.deepEqual(retry.options, a.options);
});
test('invalid answer or malformed question is rejected', async () => {
  await assert.rejects(makeAttempt(file, q, 0, 1, 'quiz'));
  await assert.rejects(makeAttempt(file, q, 4, 4, 'quiz'));
  await assert.rejects(makeAttempt(file, { ...q, correctAnswer: 4 }, 4, 1, 'quiz'));
  await assert.rejects(makeAttempt(file, { ...q, options: ['only'] }, 4, 1, 'quiz'));
});
test('lecture and status filters work jointly and corrected questions remain available', () => {
  const rows = [{ lecture_fingerprint: 'a', corrected: true }, { lecture_fingerprint: 'a', corrected: false }, { lecture_fingerprint: 'b', corrected: false }];
  assert.deepEqual(filterMistakes(rows, 'a', 'review'), [rows[1]]);
  assert.deepEqual(filterMistakes(rows, 'all', 'corrected'), [rows[0]]);
  assert.deepEqual(filterMistakes(rows, 'all', 'all'), rows);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import katex from 'katex';
import { markStudyMath } from '../src/components/studyMath.js';

test('format slide 7 set expressions as complete inline equations', () => {
  for (const expr of [
    'A_{1}', 'A_{2} \\subseteq A',
    'R(A_{1}) \\subseteq R(A_{2})',
    'R(A_{1} \\cup A_{2}) = R(A_{1}) \\cup R(A_{2})',
    'R(A_{1} \\cap A_{2}) \\subseteq R(A_{1}) \\cap R(A_{2})',
  ]) {
    assert.equal(markStudyMath(expr), '\\(' + expr + '\\)');
    assert.match(katex.renderToString(expr), /<math/);
  }
});

test('preserve prose, code and previously formatted math', () => {
  const input = 'C++ std::vector user_id A_1 `A_{2}` شرح \\(A_{1}\\) \\[x^{2}\\]';
  assert.equal(markStudyMath(input), input);
  assert.equal(markStudyMath('If A_{1} \\subseteq A_{2} then'), 'If \\(A_{1} \\subseteq A_{2}\\) then');
});

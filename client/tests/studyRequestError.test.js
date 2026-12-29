import test from 'node:test';
import assert from 'node:assert/strict';
import { studyRequestError, displayStudyError, remainingSeconds } from '../src/services/studyRequestError.js';

test('Fahhem 429 opens timed notice; upstream 429 and invalid timing remain normal errors', () => {
  const original = Date.now;
  Date.now = () => 1000;
  try {
    const body = { code: 'FAHHEM_RATE_LIMIT', error: 'Pause', retryAfterSeconds: 24 };
    assert.deepEqual(displayStudyError(studyRequestError({ status: 429 }, body, 'Fallback')), { message: 'Pause', retryAt: 25000 });
    assert.equal(displayStudyError(studyRequestError({ status: 429 }, { error: 'Provider limit' }, 'Fallback')), 'Provider limit');
    assert.equal(displayStudyError(studyRequestError({ status: 429 }, { ...body, retryAfterSeconds: 301 }, 'Fallback')), 'Pause');
    assert.equal(remainingSeconds(25000, 1000), 24);
    assert.equal(remainingSeconds(25000, 24999), 1);
    assert.equal(remainingSeconds(25000, 25000), 0);
  } finally { Date.now = original; }
});

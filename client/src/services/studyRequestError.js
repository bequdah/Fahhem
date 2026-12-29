// Only a Fahhem limiter response activates the countdown; a provider 429
// remains the normal upstream error. No retries are made automatically.
export function studyRequestError(response, data, fallback) {
  const error = new Error(typeof data?.error === 'string' && data.error ? data.error : fallback);
  if (response.status === 429 && data?.code === 'FAHHEM_RATE_LIMIT' &&
      Number.isInteger(data.retryAfterSeconds) && data.retryAfterSeconds > 0 && data.retryAfterSeconds <= 300) {
    error.retryAt = Date.now() + data.retryAfterSeconds * 1000;
  }
  return error;
}
export function displayStudyError(error, fallback) {
  const message = error?.message || fallback;
  return Number.isFinite(error?.retryAt) ? { message, retryAt: error.retryAt } : message;
}
export function remainingSeconds(retryAt, now = Date.now()) {
  return Math.max(0, Math.ceil((retryAt - now) / 1000));
}

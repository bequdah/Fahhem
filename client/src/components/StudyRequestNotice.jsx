import { useEffect, useState } from 'react';
import { remainingSeconds } from '../services/studyRequestError';

export default function StudyRequestNotice({ error, onRetry, retryLabel = 'حاول مرة ثانية', className = 'error-message' }) {
  const retryAt = error?.retryAt;
  const [seconds, setSeconds] = useState(() => retryAt ? remainingSeconds(retryAt) : 0);
  useEffect(() => {
    if (!retryAt) return;
    const tick = () => {
      const left = remainingSeconds(retryAt);
      setSeconds(left);
      if (!left) window.clearInterval(timer);
    };
    const timer = window.setInterval(tick, 250);
    tick();
    return () => window.clearInterval(timer);
  }, [retryAt]);
  if (!retryAt) return <div role="alert" dir="rtl">
    <p className={className}>{error}</p>
    {onRetry && <button type="button" className="retry-button" onClick={onRetry}>{retryLabel}</button>}
  </div>;
  return <section className="rate-limit-notice" dir="rtl">
    <div className="rate-limit-heading" role="status">
      <span className="rate-limit-clock" aria-hidden="true">◷</span>
      <strong dir="ltr">Take a moment</strong>
    </div>
    <p>{error.message}</p>
    <div className="rate-limit-footer">
      <span dir="ltr">{seconds > 0 ? `Try again in ${seconds}s` : 'Ready to try again'}</span>
      {onRetry && <button type="button" className="retry-button" disabled={seconds > 0} onClick={onRetry}>{retryLabel}</button>}
    </div>
  </section>;
}

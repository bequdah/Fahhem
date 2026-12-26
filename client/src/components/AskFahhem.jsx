import { apiFetch } from '../services/api';
import { useEffect, useRef, useState } from 'react';
import StudyText from './StudyText';

const MAX_QUESTION_LENGTH = 1000;
const HISTORY_LIMIT = 6;

function FaheemWordmark() {
  return <span className="fahhem-wordmark faheem-wordmark" aria-label="Faheem">FA<span className="accent">HE</span>EM</span>;
}

export default function AskFahhem({ source, explanation, slideNumber, children }) {
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState([]);
  const active = useRef(null);
  const content = useRef(null);
  const lastTurn = useRef(null);
  const input = useRef(null);
  const pending = turns.at(-1)?.status === 'loading';

  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
  }, []);

  useEffect(() => {
    if (!turns.length || !content.current || !lastTurn.current) return;
    const container = content.current;
    container.scrollTop += lastTurn.current.getBoundingClientRect().top -
      container.getBoundingClientRect().top - 16;
  }, [turns]);

  async function send(question, retry = false) {
    const cleaned = question.trim();
    if (!cleaned || cleaned.length > MAX_QUESTION_LENGTH || active.current) return;
    const previous = retry ? turns.slice(0, -1) : turns;
    const history = previous.filter(turn => turn.status === 'success').slice(-HISTORY_LIMIT)
      .map(({ question, answer, contextOffsets }) => ({ question, answer, contextOffsets }));
    const controller = new AbortController();
    active.current = controller;
    if (!retry) setDraft('');
    setTurns([...previous, { question: cleaned, status: 'loading' }]);
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, source.context?.length ? 100000 : 65000);

    try {
      const response = await apiFetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...source, question: cleaned, explanation, history }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || 'تعذر إكمال السؤال. حاول مرة ثانية.');
      if (typeof data?.answer !== 'string' || !data.answer.trim() || !Array.isArray(data.contextOffsets)) {
        throw new Error('لم يتم استلام إجابة صالحة. حاول مرة ثانية.');
      }
      if (active.current !== controller) return;
      setTurns([...previous, { question: cleaned, status: 'success', answer: data.answer, contextOffsets: data.contextOffsets }]);
    } catch (error) {
      if (active.current !== controller) return;
      setTurns([...previous, {
        question: cleaned, status: 'error',
        error: timedOut ? 'تأخر الرد. جرّب مرة ثانية.' : error.message || 'تعذر الاتصال بالخادم.',
      }]);
    } finally {
      window.clearTimeout(timeout);
      if (active.current === controller) active.current = null;
    }
  }

  function submit(event) {
    event.preventDefault();
    send(draft);
    input.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <div className="explanation-content" dir="rtl" ref={content}>
        {children}
        {!!turns.length && (
          <section className="ask-thread" aria-label="Ask Faheem conversation" aria-live="polite" aria-relevant="additions text">
            {turns.map((turn, index) => (
              <article className="ask-turn" ref={index === turns.length - 1 ? lastTurn : undefined} key={index}>
                <div className="ask-question" dir="auto">{turn.question}</div>
                <div className="ask-answer" dir="rtl">
                  <p className="ask-answer-name" dir="ltr"><FaheemWordmark /></p>
                  {turn.status === 'loading' && <p className="study-loading" role="status"><span className="loading-spinner" aria-hidden="true" />جاري الإجابة...</p>}
                  {turn.status === 'success' && (
                    <>
                      <p className="ask-answer-text"><StudyText text={turn.answer} highlightEnglish /></p>
                      {!!turn.contextOffsets.length && <small className="context-reference" dir="ltr">Context: {turn.contextOffsets.map(offset => `Slide ${slideNumber + offset}`).join(' · ')}</small>}
                    </>
                  )}
                  {turn.status === 'error' && (
                    <div role="alert">
                      <p className="error-message">{turn.error}</p>
                      {index === turns.length - 1 && <button type="button" className="retry-button" onClick={() => send(turn.question, true)}>حاول مرة ثانية</button>}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
      <form className="ask-composer" aria-label="Ask Faheem" onSubmit={submit}>
        <label htmlFor="ask-question" className="ask-label">Ask <FaheemWordmark /></label>
        <div className="ask-input-row">
          <textarea
            ref={input}
            id="ask-question"
            dir="auto"
            value={draft}
            maxLength={MAX_QUESTION_LENGTH}
            rows={1}
            placeholder="اسأل عن نقطة مش فاهمها..."
            onChange={event => setDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (!pending) submit(event);
              }
            }}
          />
          <button type="submit" className="ask-send" disabled={pending || !draft.trim()} aria-label="Send question">Send</button>
        </div>
      </form>
    </>
  );
}

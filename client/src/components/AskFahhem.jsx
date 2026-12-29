import { apiFetch } from '../services/api';
import { studyRequestError, displayStudyError } from '../services/studyRequestError';
import StudyRequestNotice from './StudyRequestNotice';
import { useEffect, useRef, useState } from 'react';
import StudyText from './StudyText';

const MAX_QUESTION_LENGTH = 1000;
const HISTORY_LIMIT = 6;

function FaheemWordmark() {
  return <span className="fahhem-wordmark faheem-wordmark" aria-label="Faheem">FA<span className="accent">HE</span>EM</span>;
}

export default function AskFahhem({ source, explanation, slideNumber, children }) {
  const [listening, setListening] = useState(false);
  const [audioOpened, setAudioOpened] = useState(false);
  const [AudioPanel, setAudioPanel] = useState(null);
  const [audioLoadError, setAudioLoadError] = useState(false);
  const [audioLoadAttempt, setAudioLoadAttempt] = useState(0);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState([]);
  const active = useRef(null);
  const content = useRef(null);
  const lastTurn = useRef(null);
  const input = useRef(null);
  const pending = turns.at(-1)?.status === 'loading';

  // This component mounts only after the written explanation succeeds. Defer the
  // audio code until the browser has a chance to display that result. Importing
  // the module is local UI preparation only, not a Gemini request.
  useEffect(() => {
    let disposed = false;
    const timer = window.setTimeout(() => {
      import('./LectureAudio').then(module => {
        if (!disposed) setAudioPanel(() => module.default);
      }).catch(() => {
        if (!disposed) setAudioLoadError(true);
      });
    }, 0);
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [audioLoadAttempt]);

  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
  }, []);

  useEffect(() => {
    if (listening || !turns.length || !content.current || !lastTurn.current) return;
    const container = content.current;
    container.scrollTop += lastTurn.current.getBoundingClientRect().top -
      container.getBoundingClientRect().top - 16;
  }, [turns, listening]);

  async function send(question, retry = false) {
    const cleaned = question.trim();
    if (!cleaned || cleaned.length > MAX_QUESTION_LENGTH || active.current) return;
    const previous = retry ? turns.slice(0, -1) : turns;
    const history = previous.filter(turn => turn.status === 'success').slice(-HISTORY_LIMIT)
      .map(({ question, answer, contextOffsets, usesOutsideKnowledge }) => ({ question, answer, contextOffsets, usesOutsideKnowledge }));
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
      if (!response.ok) throw studyRequestError(response, data, 'تعذر إكمال السؤال. حاول مرة ثانية.');
      if (typeof data?.answer !== 'string' || !data.answer.trim() || !Array.isArray(data.contextOffsets)) {
        throw new Error('لم يتم استلام إجابة صالحة. حاول مرة ثانية.');
      }
      if (active.current !== controller) return;
      setTurns([...previous, { question: cleaned, status: 'success', answer: data.answer, contextOffsets: data.contextOffsets, usesOutsideKnowledge: data.usesOutsideKnowledge === true }]);
    } catch (error) {
      if (active.current !== controller) return;
      setTurns([...previous, {
        question: cleaned, status: 'error',
        error: timedOut ? 'تأخر الرد. جرّب مرة ثانية.' : displayStudyError(error, 'تعذر الاتصال بالخادم.'),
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
      <div className="lecture-tabs" role="group" aria-label="Study mode">
        <button type="button" aria-pressed={!listening} onClick={() => setListening(false)}>Explanation</button>
        <button type="button" aria-pressed={listening} onClick={() => { setAudioOpened(true); setListening(true); }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 14v-3a9 9 0 0 1 18 0v3"/><rect x="3" y="12" width="4" height="7" rx="2"/><rect x="17" y="12" width="4" height="7" rx="2"/></svg>
          Listen
        </button>
      </div>
      <div className="explanation-content" dir="rtl" ref={content} hidden={listening}>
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
                      {turn.usesOutsideKnowledge && <small className="ask-outside-note" title="من معرفة النموذج العامة، دون بحث ويب مباشر">يتضمن توضيحًا من خارج المحاضرة</small>}
                    </>
                  )}
                  {turn.status === 'error' && (
                    <StudyRequestNotice error={turn.error} onRetry={index === turns.length - 1 ? () => send(turn.question, true) : undefined} />
                  )}
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
      <form className="ask-composer" hidden={listening} aria-label="Ask Faheem" onSubmit={submit}>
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
      {AudioPanel && audioOpened && <AudioPanel active={listening} explanation={explanation} />}
      {listening && !AudioPanel && <section className="lecture-audio" dir="rtl">
        {audioLoadError ? <div className="lecture-audio-state" role="alert">
          <p className="error-message">تعذّر تحميل مشغّل الصوت. جرّب مرة ثانية أو حدّث الصفحة.</p>
          <button className="retry-button" type="button" onClick={() => { setAudioLoadError(false); setAudioLoadAttempt(n => n + 1); }}>حاول مرة ثانية</button>
        </div> : <div className="lecture-audio-state" role="status"><span className="loading-spinner" aria-hidden="true" /><strong>جاري تجهيز مشغّل الصوت...</strong></div>}
      </section>}
    </>
  );
}

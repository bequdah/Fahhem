import { apiFetch } from '../services/api';
import { studyRequestError, displayStudyError } from '../services/studyRequestError';
import StudyRequestNotice from './StudyRequestNotice';
import { useEffect, useRef, useState } from 'react';
import StudyText from './StudyText';
import WaitingArcade from './WaitingArcade';

const counts = [5, 10, 15, 20, 30];
const difficulties = ['easy', 'medium', 'hard', 'mixed'];
const letters = ['A', 'B', 'C', 'D'];

export default function ExamMode({ open, slides, prepareImage, onClose, onReview, onSubmitAttempts, syncNotice, onMistakeBank }) {
  const [scope, setScope] = useState('all');
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState(String(slides.length));
  const [count, setCount] = useState(slides.length < 2 ? 5 : 10);
  const [difficulty, setDifficulty] = useState('mixed');
  const [phase, setPhase] = useState('setup');
  const [gamesOpen, setGamesOpen] = useState(false);
  const gamesOpenRef = useRef(false);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [missesOnly, setMissesOnly] = useState(true);
  const request = useRef(null);
  const submitted = useRef(false);
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const content = useRef(null);

  const start = scope === 'all' ? 1 : Number(from);
  const end = scope === 'all' ? slides.length : Number(to);
  const validRange = Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end >= start && end <= slides.length;
  const validCount = validRange && count <= (end - start + 1) * 5;
  const sourceCount = validCount ? Math.min(end - start + 1, count * 2, 30) : 0;
  const answered = Object.keys(answers).length;
  const score = questions.filter((q, i) => answers[i] === q.correctAnswer).length;

  function showGames() {
    gamesOpenRef.current = true;
    setGamesOpen(true);
  }

  function leaveGames() {
    gamesOpenRef.current = false;
    setGamesOpen(false);
    setPhase(current => current === 'ready' ? 'exam' : current);
  }

  function close() {
    leaveGames();
    if (request.current) {
      request.current.abort();
      request.current = null;
      setPhase('setup');
    }
    setConfirm(false);
    onClose();
  }

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    function handleKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (gamesOpenRef.current) leaveGames();
        else close();
      } else if (event.key === 'Tab') {
        const controls = [...dialog.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')];
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKey);
      previousFocus?.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => { if (phase !== 'ready') content.current?.scrollTo({ top: 0 }); }, [phase, index, open]);

  async function generate() {
    if (!validCount || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    // Match backend batch limits: five questions AND five sampled slides.
    // Allow 120 s per batch, one possible fallback, and 60 s preparation/network.
    const batchCount = Math.max(Math.ceil(count / 5), Math.ceil(sourceCount / 5));
    const examBudgetMs = (batchCount + 1) * 120000 + 60000;
    const timeout = setTimeout(() => controller.abort(new Error('تأخر تجهيز الامتحان. جرّب مرة ثانية.')), examBudgetMs);
    setError('');
    leaveGames();
    setPhase('loading');
    try {
      const sources = [];
      for (let i = 0; i < sourceCount; i++) {
        controller.signal.throwIfAborted();
        const number = sourceCount === 1 ? start : start + Math.round(i * (end - start) / (sourceCount - 1));
        const slide = slides[number - 1];
        let image = await prepareImage(slide.image, 1200, 0.72);
        if (image.length > 300000) image = await prepareImage(slide.image, 960, 0.55);
        if (image.length > 300000) image = await prepareImage(slide.image, 720, 0.45);
        if (image.length > 300000) throw new Error('تعذر ضغط صورة ضمن الحد المطلوب.');
        sources.push({ number, image, text: slide.text?.slice(0, 12000) || '' });
      }
      controller.signal.throwIfAborted();
      const response = await apiFetch('/api/exam', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ count, difficulty, range: { start, end }, slides: sources }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw studyRequestError(response, result, 'تعذر تجهيز الامتحان.');
      if (!Array.isArray(result?.questions) || result.questions.length !== count) throw new Error('لم يتم استلام امتحان صالح.');
      if (request.current !== controller) return;
      submitted.current = false;
      setQuestions(result.questions);
      setAnswers({});
      setIndex(0);
      setConfirm(false);
      setMissesOnly(true);
      setPhase(gamesOpenRef.current ? 'ready' : 'exam');
    } catch (err) {
      if (request.current !== controller) return;
      leaveGames();
      setError(controller.signal.aborted ? controller.signal.reason?.message || 'تأخر تجهيز الامتحان.' : displayStudyError(err, 'تعذر تجهيز الامتحان.'));
      setPhase('setup');
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) request.current = null;
    }
  }

  function submit() {
    if (answered < questions.length && !confirm) { setConfirm(true); return; }
    if (submitted.current) return;
    submitted.current = true;
    setConfirm(false);
    onSubmitAttempts?.(questions, answers);
    setPhase('results');
  }

  if (!open) return null;
  const question = questions[index];
  const groups = new Map();
  if (phase === 'results') questions.forEach((q, i) => {
    const key = q.sourceSlide;
    const item = groups.get(key) || { correct: 0, total: 0, topics: new Set() };
    item.total++;
    if (answers[i] === q.correctAnswer) item.correct++;
    item.topics.add(q.topic);
    groups.set(key, item);
  });

  return (
    <div className="explanation-backdrop">
      <section ref={dialog} className="explanation-modal exam-modal" role="dialog" aria-modal="true" aria-labelledby="exam-title" dir="ltr">
        <header className="explanation-header exam-header">
          <div><p className="explanation-brand">FA<span>HH</span>EM</p><h1 id="exam-title">Exam Mode</h1></div>
          <button ref={closeButton} className="close-explanation" type="button" aria-label="Close exam" onClick={close}>×</button>
        </header>
        <div ref={content} className="exam-content">
          {phase === 'setup' && (
            <div className="exam-setup">
              <h2>Configure your exam</h2>
              <p className="exam-muted">Test your understanding of the lecture, without hints until you submit.</p>
              <fieldset><legend>Slide range</legend>
                <div className="exam-segments">
                  <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>Entire lecture <small>{slides.length} slides</small></button>
                  <button type="button" aria-pressed={scope === 'range'} onClick={() => setScope('range')}>Custom range</button>
                </div>
                {scope === 'range' && <div className="exam-range"><label>From slide<input type="number" min="1" max={slides.length} value={from} onChange={e => setFrom(e.target.value)} /></label><label>To slide<input type="number" min="1" max={slides.length} value={to} onChange={e => setTo(e.target.value)} /></label></div>}
              </fieldset>
              <fieldset><legend>Number of questions</legend><div className="exam-segments exam-counts">{counts.map(n => <button key={n} type="button" aria-pressed={count === n} disabled={!validRange || n > (end - start + 1) * 5} onClick={() => setCount(n)}>{n}</button>)}</div></fieldset>
              <fieldset><legend>Difficulty</legend><div className="exam-segments exam-difficulties">{difficulties.map(level => <button key={level} type="button" aria-pressed={difficulty === level} onClick={() => setDifficulty(level)}>{level}</button>)}</div></fieldset>
              {!validCount && <p className="exam-error" role="status">Choose a valid range and question count (up to 5 questions per slide).</p>}
              {validCount && sourceCount < end - start + 1 && <p className="exam-muted">For this exam, {sourceCount} slides are sampled evenly across your selected range.</p>}
              {error && <StudyRequestNotice error={error} className="exam-error" onRetry={error?.retryAt && validCount ? generate : undefined} retryLabel="Start exam" />}
              {!error?.retryAt && <button type="button" className="exam-primary" disabled={!validCount} onClick={generate}>Start exam</button>}
            </div>
          )}
          {(phase === 'loading' || phase === 'ready') && (
            gamesOpen ? <>
              <div className={`exam-wait-status ${phase === 'ready' ? 'ready' : ''}`}>
                {phase === 'loading' && <span className="loading-spinner" aria-hidden="true" />}
                <div role="status"><strong>{phase === 'ready' ? 'Your exam is ready' : 'Preparing your exam'}</strong><p>{phase === 'ready' ? 'Start whenever you are ready.' : 'Generation continues while you play.'}</p></div>
                {phase === 'ready' ? <button type="button" className="exam-primary" onClick={leaveGames}>Start exam</button> : <button type="button" className="exam-secondary arcade-wait-exit" onClick={leaveGames}>Back to waiting</button>}
              </div>
              <WaitingArcade ready={phase === 'ready'} />
            </> : phase === 'loading' ? <div className="exam-loading">
              <span className="loading-spinner" aria-hidden="true" />
              <div role="status"><h2>Preparing your exam</h2><p className="exam-muted">Analyzing slide content in small batches. Larger exams may take a few minutes.</p></div>
              <button className="exam-arcade-trigger" type="button" dir="rtl" onClick={showGames}>زهقان تستنى؟ اكبس علي</button>
              <button className="exam-secondary" type="button" onClick={close}>Cancel</button>
            </div> : <div className="exam-loading"><h2>Your exam is ready</h2><button className="exam-primary" type="button" onClick={leaveGames}>Start exam</button></div>
          )}
          {phase === 'exam' && question && <>
            <div className="exam-progress-label"><span>Question {index + 1} of {questions.length}</span><span>{answered} answered</span></div>
            <progress className="exam-progress" value={answered} max={questions.length} aria-label="Questions answered" />
            <div className="exam-question-nav" aria-label="Question navigation">{questions.map((_, i) => <button key={i} type="button" className={answers[i] !== undefined ? 'answered' : ''} aria-current={index === i ? 'step' : undefined} aria-label={`Question ${i + 1}${answers[i] !== undefined ? ', answered' : ''}`} onClick={() => { setIndex(i); setConfirm(false); }}>{i + 1}</button>)}</div>
            <h2 className="exam-question"><StudyText text={question.question} /></h2>
            <div className="exam-options">{question.options.map((option, i) => <button key={i} type="button" className={`exam-option ${answers[index] === i ? 'chosen' : ''}`} aria-pressed={answers[index] === i} onClick={() => { setAnswers(old => ({ ...old, [index]: i })); setConfirm(false); }}><span className="exam-letter">{letters[i]}</span><span><StudyText text={option} /></span></button>)}</div>
            {confirm && <p className="exam-error" role="alert">{questions.length - answered} unanswered questions will be marked incorrect. Submit anyway?</p>}
            <div className="exam-controls"><button type="button" className="exam-secondary" disabled={index === 0} onClick={() => { setIndex(i => i - 1); setConfirm(false); }}>Previous</button><button type="button" className="exam-secondary" disabled={index === questions.length - 1} onClick={() => { setIndex(i => i + 1); setConfirm(false); }}>Next</button><button type="button" className="exam-primary" onClick={submit}>{confirm ? 'Confirm submission' : 'Submit exam'}</button></div>
          </>}
          {phase === 'results' && <>
            {syncNotice}
            <div className="exam-score"><div><p className="exam-muted">Your score</p><strong>{Math.round(score / questions.length * 100)}%</strong></div><div><h2>{score} / {questions.length} correct</h2><p className="exam-muted">{questions.length - score} to review · {questions.length - answered} unanswered</p></div></div>
            <h2 className="exam-section-title">Performance by slide</h2>
            <div className="exam-breakdown">{[...groups].sort((a, b) => a[0] - b[0]).map(([slide, item]) => <div className="exam-breakdown-row" key={slide}><div><button type="button" className="exam-link" onClick={() => onReview(slide)}>Slide {slide}</button><p className="exam-muted">{[...item.topics].join(' · ')}</p></div><progress value={item.correct} max={item.total} aria-label={`Slide ${slide} score`} /><strong>{item.correct}/{item.total}</strong></div>)}</div>
            <div className="exam-review-header"><h2 className="exam-section-title">Review answers</h2><label><input type="checkbox" checked={missesOnly} onChange={e => setMissesOnly(e.target.checked)} /> Mistakes only</label></div>
            {missesOnly && score === questions.length && <p className="exam-muted">No mistakes. Great work!</p>}
            {questions.map((q, i) => (!missesOnly || answers[i] !== q.correctAnswer) && <article key={i} className="exam-review"><div className="exam-review-meta"><span>Question {i + 1}</span><button type="button" className="exam-link" onClick={() => onReview(q.sourceSlide)}>Review slide {q.sourceSlide}</button></div><h3><StudyText text={q.question} /></h3><div className="exam-options">{q.options.map((option, j) => <div key={j} className={`exam-option ${j === q.correctAnswer ? 'correct' : answers[i] === j ? 'incorrect' : ''}`}><span className="exam-letter">{letters[j]}</span><span><StudyText text={option} />{j === q.correctAnswer && <small>Correct answer</small>}{answers[i] === j && <small>Your answer</small>}</span></div>)}</div>{answers[i] === undefined && <p className="exam-muted">Not answered</p>}<p className="exam-feedback" dir="rtl"><StudyText text={q.explanation} highlightEnglish /></p></article>)}
            {onMistakeBank && <button type="button" className="exam-secondary" onClick={onMistakeBank}>Open Mistake Bank</button>}
            <button type="button" className="exam-primary" onClick={() => { setQuestions([]); setAnswers({}); setPhase('setup'); }}>New exam</button>
          </>}
        </div>
      </section>
    </div>
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import AccountMenu from './AccountMenu';
import StudyText from './StudyText';
import { deleteMistake, listMistakes } from '../services/mistakes';
import { filterMistakes, retryAttempt } from '../services/mistakeLogic';

export function MistakeSync({ queue }) {
  if (!queue.pending && !queue.error) return null;
  return <div className="mistake-sync" role={queue.error ? 'alert' : 'status'}>
    <span>{queue.error ? 'Mistake Bank could not sync. Your attempts are waiting in this tab.' : 'Saving study attempts…'}</span>
    {queue.error && <button className="account-secondary" type="button" onClick={queue.retry}>Retry sync</button>}
  </div>;
}

function QuestionOptions({ row, selected, onSelect }) {
  const answered = selected !== undefined;
  return <div className="exam-options">{row.options.map((option, i) => (
    <button key={i} type="button" className={`exam-option ${answered ? i === row.correct_answer ? 'correct' : i === selected ? 'incorrect' : '' : ''}`}
      disabled={answered} onClick={() => onSelect(i)}>
      <span className="exam-letter">{String.fromCharCode(65 + i)}</span>
      <span><StudyText text={option} />{answered && i === row.correct_answer && <small>Correct answer</small>}{answered && i === selected && <small>Your answer</small>}</span>
    </button>
  ))}</div>;
}

function MistakePractice({ items, onAttempt, onClose }) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const lock = useRef(false);
  const row = items[index];
  const selected = answers[index];
  const finished = index >= items.length;
  const score = items.filter((item, i) => answers[i] === item.correct_answer).length;
  function answer(i) {
    if (lock.current || selected !== undefined) return;
    lock.current = true;
    setAnswers(old => ({ ...old, [index]: i }));
    onAttempt(row, i);
  }
  return <section className="mistake-practice" aria-labelledby="practice-title">
    <div className="mistake-practice-top"><h2 id="practice-title">Practice mistakes</h2><button type="button" className="account-secondary" onClick={onClose}>Exit practice</button></div>
    {finished ? <div className="mistake-finish"><h3>{score} / {items.length} correct</h3><p>{score === items.length ? 'Great work! You answered every question correctly.' : 'Keep reviewing the questions you missed.'}</p><button className="account-primary" type="button" onClick={onClose}>Back to Mistake Bank</button></div> :
      <>
        <div className="exam-progress-label"><span>Question {index + 1} of {items.length}</span><span>{Object.keys(answers).length} answered</span></div>
        <progress className="exam-progress" aria-label="Practice progress" value={Object.keys(answers).length} max={items.length} />
        <p className="mistake-source">{row.lecture_name} · Slide {row.source_slide}</p>
        <h3 className="exam-question"><StudyText text={row.question} /></h3>
        <QuestionOptions row={row} selected={selected} onSelect={answer} />
        {selected !== undefined && <><p className={`mistake-feedback ${selected === row.correct_answer ? 'is-correct' : ''}`} role="status">{selected === row.correct_answer ? 'Correct! This mistake will be marked as corrected when synced.' : 'Not quite. It stays in your review list.'}</p><p className="exam-feedback" dir="auto"><StudyText text={row.explanation} highlightEnglish /></p><button className="account-primary" type="button" onClick={() => { lock.current = false; setIndex(i => i + 1); }}>{index + 1 === items.length ? 'Finish practice' : 'Next question'}</button></>}
      </>}
  </section>;
}

function DeleteMistakeDialog({ row, deleting, ready, error, onCancel, onConfirm }) {
  const dialog = useRef(null);
  const cancel = useRef(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    cancel.current?.focus();
    return () => { if (element.open) element.close(); };
  }, []);

  return <dialog ref={dialog} className="mistake-delete-dialog" aria-labelledby="mistake-delete-title" aria-describedby="mistake-delete-description"
    onCancel={event => { event.preventDefault(); if (!deleting) onCancel(); }}>
    <div className="mistake-delete-icon" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4h8v2M5 6l1 14h12l1-14M10 10v6M14 10v6" /></svg>
    </div>
    <h2 id="mistake-delete-title">Delete this mistake?</h2>
    <p id="mistake-delete-description">This question and its mistake history will be removed from your Mistake Bank. This cannot be undone.</p>
    <div className="mistake-delete-preview">
      <span className="mistake-source">{row.lecture_name} · Slide {row.source_slide}</span>
      <p><StudyText text={row.question} /></p>
    </div>
    {error && <p className="mistake-delete-error" role="alert">{error}</p>}
    <div className="mistake-delete-actions">
      <button ref={cancel} className="account-secondary" type="button" disabled={deleting} onClick={onCancel}>Cancel</button>
      <button className="account-danger" type="button" disabled={deleting || !ready} onClick={onConfirm}>{deleting ? 'Deleting…' : 'Delete mistake'}</button>
    </div>
  </dialog>;
}

export default function MistakeBank({ account, queue, onBack, onHome, onLibrary, onSignOut, onEngineering, onReview, onUploadSource, loading, progress, sourceError }) {
  const [rows, setRows] = useState([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [lecture, setLecture] = useState('all');
  const [status, setStatus] = useState('all');
  const [practice, setPractice] = useState(null);
  const [deleting, setDeleting] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const deleteLock = useRef(false);
  const bankTitle = useRef(null);
  const [source, setSource] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const upload = useRef(null);

  useEffect(() => {
    let active = true;
    setPending(true);
    setError('');
    listMistakes(account.id).then(data => { if (active) setRows(data); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [account.id, revision, queue.revision]);

  const lectures = [...new Map(rows.map(row => [row.lecture_fingerprint, row.lecture_name])).entries()];
  const filtered = filterMistakes(rows, lecture, status);
  const corrected = rows.filter(row => row.corrected).length;
  const busy = loading || reviewBusy || Boolean(deleting);
  const ready = !pending && !error && !queue.pending && !busy;
  function attempt(row, answer) {
    const event = retryAttempt(row, answer);
    queue.enqueue(async () => [event]);
  }
  function requestDelete(row) {
    if (!ready) return;
    setDeleteError('');
    setDeleteTarget(row);
  }
  async function remove() {
    const row = deleteTarget;
    if (!row || !ready || deleteLock.current) return;
    deleteLock.current = true;
    setDeleting(row.question_hash);
    setDeleteError('');
    try {
      await deleteMistake(account.id, row);
      setRows(old => old.filter(item => item.question_hash !== row.question_hash));
      setDeleteTarget(null);
      // The original Delete button no longer exists after a successful delete.
      requestAnimationFrame(() => bankTitle.current?.focus({ preventScroll: true }));
    } catch (err) {
      setDeleteError(err.message || 'Could not delete this mistake. Please try again.');
    } finally {
      deleteLock.current = false;
      setDeleting('');
    }
  }
  async function review(row) {
    setSource(null);
    setReviewBusy(true);
    try {
      if (!await onReview(row)) setSource(row);
    } catch (err) { setError(err.message || "Could not find the original lecture."); setSource(row); }
    finally { setReviewBusy(false); }
  }
  return <main className="library-page mistake-page">
    <header className="library-header"><span className="fahhem-wordmark">FA<span className="accent">HH</span>EM</span><AccountMenu account={account} onEngineering={onEngineering} onSignOut={onSignOut} onNavigate={onLibrary} onHome={onHome} inMistakes disabled={busy || Boolean(practice)} /></header>
    <section className="library-main mistake-main">
      <button className="library-home" type="button" disabled={busy} onClick={onBack}>← Back</button>
      <div className="library-heading mistake-heading"><div><h1 ref={bankTitle} tabIndex={-1}>Mistake Bank</h1><p>Learn from your mistakes, one question at a time.</p></div><button className="account-primary" type="button" disabled={!ready || !filtered.length || Boolean(practice)} onClick={() => setPractice(filtered)}>Practice mistakes</button></div>
      <MistakeSync queue={queue} />
      {error && <div className="library-alert" role="alert"><span>Could not load or update your mistakes. {error}</span><button className="account-secondary" type="button" onClick={() => setRevision(n => n + 1)}>Refresh</button></div>}
      {practice ? <MistakePractice items={practice} onAttempt={attempt} onClose={() => setPractice(null)} /> : <>
        <div className="mistake-stats">
          <div><span>Total mistakes</span><strong>{rows.length}</strong></div>
          <div className="mistake-stat-review"><span>To review</span><strong>{rows.length - corrected}</strong></div>
          <div className="mistake-stat-corrected"><span>Corrected</span><strong>{corrected}</strong></div>
        </div>
        <div className="mistake-filters"><label>Lecture<select value={lecture} onChange={e => setLecture(e.target.value)}><option value="all">All lectures</option>{lectures.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
          <label>Status<select value={status} onChange={e => setStatus(e.target.value)}><option value="all">All mistakes</option><option value="review">To review</option><option value="corrected">Corrected</option></select></label>
          <button className="account-secondary" type="button" disabled={pending || busy} onClick={() => setRevision(n => n + 1)}>Refresh</button>
        </div>
        {source && <div className="mistake-source-alert" role="status"><strong>Original lecture needed</strong><p>Open the original file for {source.lecture_name}, slide {source.source_slide}. If it was not saved or was deleted, upload the same file to review it.</p><button className="account-secondary" type="button" disabled={busy} onClick={() => upload.current?.click()}>{loading ? `Reading… ${progress}%` : 'Choose original file'}</button><button className="account-link" type="button" disabled={busy} onClick={() => setSource(null)}>Cancel</button><input ref={upload} hidden type="file" accept="application/pdf,image/png,image/jpeg" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onUploadSource(file, source); }} /></div>}
        {sourceError && <p className="account-error" role="alert">{sourceError}</p>}
        {pending ? <p className="account-muted" role="status">Loading mistakes…</p> : !error && !filtered.length ? <div className="library-empty"><h2>{rows.length ? 'No mistakes match these filters' : 'No mistakes yet'}</h2><p>{rows.length ? 'Try changing the lecture or status filter.' : 'Answer practice questions or finish an exam. Questions you get wrong will appear here automatically.'}</p></div> : <div className="mistake-list">
          {filtered.map(row => <article key={row.question_hash} className="mistake-card">
            <div className="mistake-card-meta"><span className="mistake-source">{row.lecture_name} · Slide {row.source_slide}</span><span className={`mistake-chip ${row.corrected ? 'is-correct' : ''}`}>{row.corrected ? 'Corrected' : 'To review'}</span></div>
            <h2><StudyText text={row.question} /></h2>
            <div className="mistake-answers"><div className="mistake-wrong"><small>{row.last_wrong_answer === null ? 'Last missed attempt' : 'Your last wrong answer'}</small><StudyText text={row.last_wrong_answer === null ? 'Not answered' : row.options[row.last_wrong_answer]} /></div><div className="mistake-right"><small>Correct answer</small><StudyText text={row.options[row.correct_answer]} /></div></div>
            <p className="mistake-explanation" dir="auto"><StudyText text={row.explanation} highlightEnglish /></p>
            <div className="mistake-card-footer"><span>Missed {row.wrong_count} {row.wrong_count === 1 ? 'time' : 'times'} · {row.last_source === 'exam' ? 'Exam' : row.last_source === 'quiz' ? 'Questions' : 'Practice'}</span><div><button className="account-secondary" type="button" disabled={!ready} onClick={() => setPractice([row])}>Try again</button><button className="account-secondary" type="button" disabled={busy} onClick={() => review(row)}>Review slide {row.source_slide}</button><button className="account-link mistake-delete" type="button" disabled={!ready} onClick={() => requestDelete(row)}>Delete</button></div></div>
          </article>)}
        </div>}
      </>}
    </section>
    {deleteTarget && <DeleteMistakeDialog row={deleteTarget} deleting={Boolean(deleting)} ready={ready} error={deleteError}
      onCancel={() => { if (!deleteLock.current) setDeleteTarget(null); }} onConfirm={remove} />}
  </main>;
}

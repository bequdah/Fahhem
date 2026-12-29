import { apiFetch } from './services/api';
import { studyRequestError, displayStudyError } from './services/studyRequestError';
import StudyRequestNotice from './components/StudyRequestNotice';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import StudyText from './components/StudyText';
import AskFahhem from './components/AskFahhem';
import ExamMode from './components/ExamMode';
import LectureLibrary from './components/LectureLibrary';
import AccountMenu from './components/AccountMenu';
import { downloadLecture, saveLecture, setLectureFingerprint, findLectureByFingerprint } from './services/lectures';
import MistakeBank, { MistakeSync } from './components/MistakeBank';
import { fingerprintFile, makeAttempt } from './services/mistakeLogic';
import useMistakeQueue from './services/useMistakeQueue';

const EngineeringExplorer = lazy(() => import('./components/EngineeringExplorer'));

const MAX_FILE_SIZE = 25 * 1024 * 1024;

async function tryOcr(image, onProgress) {
  try {
    const { extractTextFromImage } = await import('./services/ocrService');
    return await extractTextFromImage(image, onProgress);
  } catch (error) {
    console.warn('OCR unavailable; continuing with the slide image.', error);
    return null;
  }
}

async function readPdf(file, onProgress) {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const task = pdfjsLib.getDocument({ data: await file.arrayBuffer() });
  const slides = [];
  let ocrAvailable = true;
  try {
    const pdf = await task.promise;
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
      let text = '';
      try {
        const content = await page.getTextContent();
        text = content.items.map((item) => item.str || '').join(' ').replace(/\s+/g, ' ').trim();
      } catch (error) {
        console.warn('PDF text unavailable; trying OCR.', error);
      }
      if (!text && ocrAvailable) {
        const recognized = await tryOcr(canvas);
        if (recognized === null) ocrAvailable = false;
        else text = recognized;
      }
      slides.push({ number: pageNumber, image: canvas.toDataURL('image/jpeg', 0.85), text });
      page.cleanup();
      canvas.width = canvas.height = 0;
      onProgress(Math.round(pageNumber / pdf.numPages * 100));
    }
    return slides;
  } finally {
    await task.destroy();
  }
}

async function readImage(file, onProgress) {
  const image = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
    reader.readAsDataURL(file);
  });
  // Validate that the image can actually be decoded before OCR or presentation.
  await loadImage(image);
  const text = (await tryOcr(image, onProgress)) || '';
  onProgress(100);
  return [{ number: 1, image, text }];
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('تعذر قراءة صورة السلايد.'));
    image.src = dataUrl;
  });
}

async function prepareImageForAI(dataUrl, maxDimension = 1800, quality = 0.85) {
  const image = await loadImage(dataUrl);
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

function ExplanationBody({ explanation, slideNumber }) {
  return (
    <>
      <h1 className="explanation-title" dir="auto"><StudyText text={explanation.title} /></h1>
      {explanation.overview && <p className="explanation-overview"><StudyText text={explanation.overview} highlightEnglish /></p>}
      {explanation.sections?.map((section, sectionIndex) => (
        <section className="explanation-section" key={`${section.heading}-${sectionIndex}`}>
          <h2 dir="auto"><StudyText text={section.heading} /></h2>
          <ul>
            {section.bullets?.map((bullet, bulletIndex) => (
              <li key={`${bullet.english}-${bulletIndex}`}>
                <strong dir="ltr"><StudyText text={bullet.english} /></strong>
                <span className="explanation-detail"><StudyText text={bullet.explanation} highlightEnglish /></span>
                {bullet.contextOffsets?.length > 0 && (
                  <small className="context-reference" dir="ltr">
                    Context: {bullet.contextOffsets.map(offset => `Slide ${slideNumber + offset}`).join(' · ')}
                  </small>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function QuestionsBody({ questions, onAnswer, syncNotice }) {
  const [answers, setAnswers] = useState({});
  const answeredQuestions = useRef(new Set());
  function answer(item, index, choice) {
    if (answeredQuestions.current.has(index)) return;
    answeredQuestions.current.add(index);
    setAnswers(current => ({ ...current, [index]: choice }));
    onAnswer?.(item, choice);
  }

  return (
    <div className="questions-body" dir="ltr">
      <h1 className="explanation-title">Practice Questions</h1>
      {syncNotice}
      {questions.map((item, index) => (
        <article className="question-item" key={`${item.question}-${index}`}>
          <h2><span className="question-number">Q{index + 1}</span><span className="question-text"><StudyText text={item.question} /></span></h2>
          <div className="question-options">
            {item.options?.map((option, optionIndex) => {
              const selected = answers[index];
              const answered = selected !== undefined;
              const className = answered
                ? optionIndex === item.correctAnswer ? 'correct' : selected === optionIndex ? 'incorrect' : ''
                : '';
              return (
                <button
                  type="button"
                  className={`question-option ${className}`}
                  key={optionIndex}
                  onClick={() => answer(item, index, optionIndex)}
                  disabled={answered}
                >
                  <span className="option-letter">{String.fromCharCode(65 + optionIndex)}</span>
                  <span className="question-text"><StudyText text={option} /></span>
                  {className && <span className="answer-mark">{className === 'correct' ? '✓' : '✕'}</span>}
                </button>
              );
            })}
          </div>
          {answers[index] !== undefined && <p className={`question-feedback ${answers[index] === item.correctAnswer ? 'feedback-correct' : 'feedback-incorrect'}`} dir="rtl"><strong>{answers[index] === item.correctAnswer ? 'إجابة صحيحة' : 'إجابة خاطئة'}</strong><StudyText text={item.explanation} highlightEnglish /></p>}
        </article>
      ))}
    </div>
  );
}

function App({ account = null, onSignOut } = {}) {
  const [slides, setSlides] = useState([]);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [engineeringOpen, setEngineeringOpen] = useState(false);
  const openEngineering = useCallback(() => { setEngineeringOpen(true); window.scrollTo({ top: 0 }); }, []);
  const [fingerprint, setFingerprint] = useState(null);
  const mistakeQueue = useMistakeQueue(account?.id);
  const syncNotice = account ? <MistakeSync queue={mistakeQueue} /> : null;
  const bankScroll = useRef(0);

  const [currentFile, setCurrentFile] = useState(null);
  const [savedLecture, setSavedLecture] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const saveBusy = useRef(false);
  const [examOpen, setExamOpen] = useState(false);
  const examTrigger = useRef(null);
  const [lectureVersion, setLectureVersion] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragDepth = useRef(0);
  const fileInput = useRef(null);
  const uploadBusy = useRef(false);
  const [uploadError, setUploadError] = useState('');
  const [selectedSlide, setSelectedSlide] = useState(null);
  const [study, setStudy] = useState(null);
  const activeRequest = useRef(null);
  const modalClose = useRef(null);
  const optionsMenu = useRef(null);
  const [menuPosition, setMenuPosition] = useState(null);
  const returnFocus = useRef(null);
  const studyOpen = Boolean(study);

  function closeStudy() {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setStudy(null);
  }

  useEffect(() => () => activeRequest.current?.abort(), []);

  useEffect(() => {
    if (!studyOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSelectedSlide(null);
        closeStudy();
      }
      if (event.key === 'Tab') {
        const dialog = document.querySelector('[aria-modal="true"]');
        const controls = [...(dialog?.querySelectorAll('button:not(:disabled), textarea:not(:disabled), input:not(:disabled), [tabindex="0"]') || [])];
        if (!controls.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      returnFocus.current?.focus();
    };
  }, [studyOpen]);

  useEffect(() => {
    if (studyOpen) modalClose.current?.focus();
  }, [studyOpen]);

  // The action menu is a non-modal popover. Keep it attached to its trigger
  // without trapping focus or locking the document's scroll.
  useLayoutEffect(() => {
    if (!selectedSlide) return;
    const anchor = returnFocus.current;
    const menu = optionsMenu.current;
    if (!anchor || !menu) return;

    function positionMenu() {
      const rect = anchor.getBoundingClientRect();
      const bounds = menu.getBoundingClientRect();
      const margin = 12;
      const gap = 8;
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setSelectedSlide(null);
        return;
      }
      const left = Math.max(margin, Math.min(rect.right - bounds.width, window.innerWidth - bounds.width - margin));
      const below = rect.bottom + gap;
      const above = rect.top - bounds.height - gap;
      const fitsBelow = below + bounds.height <= window.innerHeight - margin;
      const top = Math.max(margin, Math.min(fitsBelow ? below : above, window.innerHeight - bounds.height - margin));
      setMenuPosition({ top, left });
    }

    function outsidePointer(event) {
      if (!menu.contains(event.target) && !anchor.contains(event.target)) setSelectedSlide(null);
    }

    function outsideFocus(event) {
      if (!menu.contains(event.target) && !anchor.contains(event.target)) setSelectedSlide(null);
    }

    function menuKeys(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSelectedSlide(null);
        anchor.focus({ preventScroll: true });
      } else if (event.key === 'Tab' && menu.contains(document.activeElement)) {
        setSelectedSlide(null);
        anchor.focus({ preventScroll: true });
      } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) && (menu.contains(document.activeElement) || document.activeElement === anchor)) {
        event.preventDefault();
        const items = [...menu.querySelectorAll('[role="menuitem"]')];
        const index = items.indexOf(document.activeElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : event.key === 'ArrowDown' ? (index + 1) % items.length : (index <= 0 ? items.length - 1 : index - 1);
        items[next]?.focus({ preventScroll: true });
      }
    }

    positionMenu();
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, { passive: true, capture: true });
    document.addEventListener('pointerdown', outsidePointer);
    document.addEventListener('focusin', outsideFocus);
    document.addEventListener('keydown', menuKeys);
    return () => {
      window.removeEventListener('resize', positionMenu);
      window.removeEventListener('scroll', positionMenu, true);
      document.removeEventListener('pointerdown', outsidePointer);
      document.removeEventListener('focusin', outsideFocus);
      document.removeEventListener('keydown', menuKeys);
    };
  }, [selectedSlide]);

  const menuPositioned = Boolean(menuPosition);
  useEffect(() => {
    if (selectedSlide && menuPositioned) optionsMenu.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [selectedSlide, menuPositioned]);

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) loadFile(file);
  }

  function handleDragEnter(event) {
    event.preventDefault();
    if (!Array.from(event.dataTransfer.types).includes('Files') || uploadBusy.current) return;
    dragDepth.current++;
    setIsDragging(true);
  }

  function handleDragOver(event) {
    event.preventDefault();
    event.dataTransfer.dropEffect = uploadBusy.current ? 'none' : 'copy';
  }

  function handleDragLeave(event) {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (!dragDepth.current) setIsDragging(false);
  }

  function handleDrop(event) {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    if (uploadBusy.current) return;
    if (event.dataTransfer.files.length > 1) {
      setUploadError('الرجاء رفع ملف واحد كل مرة.');
      return;
    }
    const file = event.dataTransfer.files[0];
    if (file) loadFile(file);
  }

  async function loadFile(file, existingLecture = null, review = null) {
    if (!file || uploadBusy.current || saveBusy.current) return;
    setUploadError('');
    if (file.size > MAX_FILE_SIZE) {
      setUploadError('حجم الملف كبير. الحد الأقصى هو 25MB.');
      return;
    }
    const isPdf = file.type === 'application/pdf';
    const isImage = file.type === 'image/png' || file.type === 'image/jpeg';
    if (!isPdf && !isImage) {
      setUploadError('الرجاء اختيار ملف PDF أو صورة PNG/JPG.');
      return;
    }
    uploadBusy.current = true;
    closeStudy();
    setSelectedSlide(null);
    setIsLoading(true);
    setOcrProgress(0);
    try {
      const hash = account ? await fingerprintFile(file) : null;
      if (review && hash !== review.lecture_fingerprint) throw new Error('This is not the original lecture file. Choose the same file used for the question.');
      const loadedSlides = isPdf
        ? await readPdf(file, setOcrProgress)
        : await readImage(file, setOcrProgress);
      if (!loadedSlides.length) throw new Error('الملف لا يحتوي على صفحات.');
      if (review && !loadedSlides.some(slide => slide.number === review.source_slide)) throw new Error('The original slide is not available in this file.');
      setSlides(loadedSlides);
      setFingerprint(hash);
      if (existingLecture && hash && existingLecture.file_fingerprint !== hash) {
        // Older saved lectures are linked on their first open after the migration.
        setLectureFingerprint(existingLecture.id, hash).catch(() => console.warn('Could not link saved lecture fingerprint.'));
      }
      setCurrentFile(account ? file : null);
      setSavedLecture(existingLecture);
      setSaveError('');
      setLectureVersion(version => version + 1);
      setExamOpen(false);
      setCurrentIndex(review ? review.source_slide - 1 : 0);
      if (review) {
        setBankOpen(false);
        scrollToSlide(review.source_slide);
      } else window.scrollTo({ top: 0 });
      return true;
    } catch (loadError) {
      setUploadError(loadError.message || 'تعذر معالجة الملف.');
      return false;
    } finally {
      uploadBusy.current = false;
      setIsLoading(false);
    }
  }

  async function requestStudy(slide, mode) {
    if (activeRequest.current) return;
    setSelectedSlide(null);
    const controller = new AbortController();
    activeRequest.current = controller;
    setStudy({ slide: slide.number, mode, status: 'loading' });
    let timedOut = false;
    const started = performance.now();
    // Allow the API's bounded fallback and cache/auth overhead to finish.
    // Questions keep their previous timeout.
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, mode === 'explain' ? (slides.length > 1 ? 115000 : 85000) : 65000);

    try {
      const image = await prepareImageForAI(slide.image);
      const context = [];
      if (mode === 'explain') {
        // Candidate images stay within the current uploaded lecture. The server
        // initially sends only offsets ±1 to Gemini and expands at most once.
        for (const offset of [-1, 1, -2, 2]) {
          if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
          const neighbor = slides[slide.number - 1 + offset];
          if (!neighbor) continue;
          context.push({
            offset,
            text: neighbor.text,
            image: await prepareImageForAI(neighbor.image, 1400, 0.78),
          });
        }
      }
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const source = { text: slide.text, image, ...(context.length ? { context } : {}) };
      const preparedAt = performance.now();
      const prepareMs = Math.round(preparedAt - started);
      console.info(`[Fahhem] mode=${mode} prepare_ms=${prepareMs} context_images=${context.length}`);
      const response = await apiFetch(`/api/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Fahhem-Prepare-Ms': String(prepareMs) },
        body: JSON.stringify(source),
        signal: controller.signal,
      });
      const result = await response.json().catch(() => null);
      console.info(`[Fahhem] mode=${mode} status=${response.status} api_ms=${Math.round(performance.now() - preparedAt)}`);
      if (!response.ok) throw studyRequestError(response, result, `تعذر إكمال الطلب (${response.status}).`);
      const data = mode === 'explain' ? result?.explanation : result?.questions;
      if (mode === 'explain' ? !data?.sections?.length : !Array.isArray(data) || !data.length) {
        throw new Error('لم يتم استلام نتيجة صالحة. حاول مرة ثانية.');
      }
      if (activeRequest.current !== controller) return;
      setStudy({ slide: slide.number, mode, status: 'success', data, ...(mode === 'explain' ? { source } : {}) });
    } catch (error) {
      if (activeRequest.current !== controller) return;
      setStudy({
        slide: slide.number, mode, status: 'error',
        error: timedOut ? 'تأخر الرد. جرّب مرة ثانية.' : displayStudyError(error, 'تعذر الاتصال بالخادم.'),
      });
    } finally {
      console.info(`[Fahhem] mode=${mode} total_ms=${Math.round(performance.now() - started)} cancelled=${controller.signal.aborted} timeout=${timedOut}`);
      window.clearTimeout(timeoutId);
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  }

  function openSlideOptions(slide, event) {
    if (!isLoading && !activeRequest.current && !examOpen) {
      returnFocus.current = event.currentTarget;
      setCurrentIndex(slide.number - 1);
      setMenuPosition(null);
      setSelectedSlide(current => current?.number === slide.number ? null : slide);
    }
  }

  async function openSavedLecture(lecture, review = null) {
    if (uploadBusy.current || saveBusy.current) return;
    uploadBusy.current = true;
    setIsLoading(true);
    setOcrProgress(0);
    setUploadError('');
    try {
      const file = await downloadLecture(lecture);
      uploadBusy.current = false;
      return await loadFile(file, lecture, review);
    } catch (error) {
      setUploadError(error.message || 'Could not open lecture.');
      return false;
    } finally {
      uploadBusy.current = false;
      setIsLoading(false);
    }
  }

  async function saveCurrentLecture() {
    if (!account || !currentFile || savedLecture || saveBusy.current) return;
    saveBusy.current = true;
    setIsSaving(true);
    setSaveError('');
    try {
      setSavedLecture(await saveLecture(currentFile, slides.length, fingerprint));
    } catch (error) {
      setSaveError(error.message || 'Could not save lecture.');
    } finally {
      saveBusy.current = false;
      setIsSaving(false);
    }
  }

  function backToLibrary() {
    if (uploadBusy.current || saveBusy.current || studyOpen || examOpen) return;
    if (!savedLecture && !window.confirm('This lecture is not saved. Return to your library anyway?')) return;
    closeStudy();
    setSelectedSlide(null);
    setExamOpen(false);
    setSlides([]);
    setLibraryOpen(true);
    setSavedLecture(null);
    setCurrentFile(null);
    setFingerprint(null);
    setSaveError('');
    setUploadError('');
    setCurrentIndex(0);
    setLectureVersion(version => version + 1);
    window.scrollTo({ top: 0 });
  }

  function recordQuizAnswer(item, selected) {
    if (!account || !fingerprint) return;
    const source = { fingerprint, name: currentFile.name };
    const slide = study.slide;
    mistakeQueue.enqueue(async () => [await makeAttempt(source, item, slide, selected, 'quiz')]);
  }

  function recordExamAnswers(questions, answers) {
    if (!account || !fingerprint) return;
    const source = { fingerprint, name: currentFile.name };
    mistakeQueue.enqueue(() => Promise.all(questions.map((item, index) =>
      makeAttempt(source, item, item.sourceSlide, answers[index], 'exam'))));
  }

  function scrollToSlide(number) {
    setCurrentIndex(number - 1);
    requestAnimationFrame(() => {
      const page = document.querySelector(`[aria-label="Slide ${number}"]`);
      page?.scrollIntoView({ block: 'center' });
      page?.querySelector('button')?.focus({ preventScroll: true });
    });
  }

  function showBank() {
    if (uploadBusy.current || saveBusy.current) return;
    bankScroll.current = window.scrollY;
    setSelectedSlide(null);
    setUploadError('');
    setBankOpen(true);
    window.scrollTo({ top: 0 });
  }
  function openBank() {
    if (studyOpen || examOpen) return;
    showBank();
  }
  function closeBank() {
    if (uploadBusy.current) return;
    setBankOpen(false);
    setUploadError('');
    requestAnimationFrame(() => window.scrollTo({ top: bankScroll.current }));
  }
  function leaveBank(toLibrary) {
    if (uploadBusy.current || saveBusy.current) return;
    if (slides.length && !savedLecture && !window.confirm('Leave this unsaved lecture? Your recorded mistakes will remain.')) return;
    setSlides([]);
    setCurrentFile(null);
    setSavedLecture(null);
    setFingerprint(null);
    setBankOpen(false);
    setLibraryOpen(toLibrary);
    setUploadError('');
    window.scrollTo({ top: 0 });
  }
  async function reviewMistake(row) {
    setUploadError('');
    if (fingerprint === row.lecture_fingerprint && slides.some(slide => slide.number === row.source_slide)) {
      setBankOpen(false);
      scrollToSlide(row.source_slide);
      return true;
    }
    const lecture = await findLectureByFingerprint(account.id, row.lecture_fingerprint);
    if (!lecture) return false;
    if (slides.length && !savedLecture && !window.confirm('Replace your current unsaved lecture?')) return false;
    return await openSavedLecture(lecture, row);
  }
  async function uploadMistakeSource(file, row) {
    if (slides.length && !savedLecture && !window.confirm('Replace your current unsaved lecture?')) return;
    await loadFile(file, null, row);
  }
  async function signOutWithPending() {
    if (mistakeQueue.pending && !window.confirm('Some study attempts are not synced. Sign out and discard pending attempts?')) throw new Error('Sign-out cancelled. Retry sync first.');
    await onSignOut();
  }

  if (account && engineeringOpen) return <Suspense fallback={<main className="home-page"><p role="status">Opening Engineering Explorer…</p></main>}><EngineeringExplorer onBack={() => setEngineeringOpen(false)} /></Suspense>;
  if (account && bankOpen) return <MistakeBank account={account} queue={mistakeQueue} onBack={closeBank}
    onHome={() => leaveBank(false)} onLibrary={() => leaveBank(true)} onSignOut={signOutWithPending} onEngineering={openEngineering}
    onReview={reviewMistake} onUploadSource={uploadMistakeSource} loading={isLoading} progress={ocrProgress} sourceError={uploadError} />;

  if (slides.length > 0) {
    return (
      <main className="reader-page">
        <header className="site-header" aria-label="Fahhem">
          <span className="fahhem-wordmark" aria-label="Fahhem">
            <span>F</span><span>A</span><span className="accent">H</span><span className="accent">H</span><span>E</span><span>M</span>
          </span>
          <div className="reader-actions">
            {account && <button className="reader-upload account-reader-back" type="button" disabled={isLoading || isSaving || studyOpen || examOpen} onClick={backToLibrary}>← My Lectures</button>}
            {account && <button className="reader-upload account-save-button" type="button" disabled={isLoading || isSaving || Boolean(savedLecture) || studyOpen || examOpen} onClick={saveCurrentLecture}>{savedLecture ? 'Saved ✓' : isSaving ? 'Saving…' : 'Save lecture'}</button>}
            <button ref={examTrigger} type="button" className="reader-exam-button" disabled={isLoading || studyOpen || examOpen} onClick={() => { setSelectedSlide(null); setExamOpen(true); }}>Exam Mode</button>
            {account && <button type="button" className="reader-mistake-button" disabled={isLoading || isSaving || studyOpen || examOpen} onClick={openBank}>Mistake Bank</button>}
            {!account && <label className="reader-upload upload-button">
              {isLoading ? `جاري قراءة الملف... ${ocrProgress}%` : 'Upload lecture'}
              <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={handleFileChange} disabled={isLoading || studyOpen || examOpen} />
            </label>}
          </div>
        </header>
        {syncNotice}
        {uploadError && <p className="reader-error error-message" role="alert">{uploadError}</p>}
        {saveError && <p className="reader-error error-message" role="alert">{saveError}</p>}

        {selectedSlide && (
          <div
            ref={optionsMenu}
            id="slide-study-menu"
            className="slide-study-menu"
            role="menu"
            aria-label={`Study actions for slide ${selectedSlide.number}`}
            dir="ltr"
            style={menuPosition ? { top: menuPosition.top, left: menuPosition.left } : { visibility: 'hidden' }}
          >
            <button type="button" role="menuitem" className="slide-study-action" onClick={() => requestStudy(selectedSlide, 'explain')}>
              <span aria-hidden="true" className="study-menu-icon study-menu-book" />
              <span>Explain Slide</span>
              <span aria-hidden="true" className="study-menu-chevron" />
            </button>
            <button type="button" role="menuitem" className="slide-study-action" onClick={() => requestStudy(selectedSlide, 'questions')}>
              <span aria-hidden="true" className="study-menu-icon study-menu-list" />
              <span>Build Questions</span>
              <span aria-hidden="true" className="study-menu-chevron" />
            </button>
          </div>
        )}

        <ExamMode key={lectureVersion} open={examOpen} slides={slides} prepareImage={prepareImageForAI} onSubmitAttempts={recordExamAnswers} syncNotice={syncNotice} onMistakeBank={account ? () => { setExamOpen(false); showBank(); } : undefined} onClose={() => {
          setExamOpen(false);
          requestAnimationFrame(() => examTrigger.current?.focus({ preventScroll: true }));
        }} onReview={number => {
          setExamOpen(false);
          setCurrentIndex(number - 1);
          requestAnimationFrame(() => {
            const page = document.querySelector(`[aria-label="Slide ${number}"]`);
            page?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            page?.querySelector('button')?.focus({ preventScroll: true });
          });
        }} />
        <section className="reader-card" aria-label="Slide viewer">
          {study && (
            <div className="explanation-backdrop">
              <section className="explanation-modal" role="dialog" aria-modal="true" aria-labelledby="study-label">
                <header className="explanation-header">
                  <div>
                    <p className="explanation-brand">FA<span>HH</span>EM</p>
                    <p id="study-label" className="explanation-label study-slide-label">
                      <span className="study-mode-sr">{study.mode === 'explain' ? 'Explanation of ' : 'Practice questions for '}</span>Slide {study.slide}
                    </p>
                  </div>
                  <div className="study-header-intro" aria-hidden="true">
                    <span className="study-header-wordmark">FA<span className="intro-h intro-h-first">H</span><span className="intro-h intro-h-second">H</span>EM</span>
                    <span className="study-header-underline" />
                  </div>
                  <button ref={modalClose} className="close-explanation" type="button" aria-label="Close" onClick={closeStudy}>×</button>
                </header>
                {study.status === 'success' && study.mode === 'explain' ? (
                  <AskFahhem source={study.source} explanation={study.data} slideNumber={study.slide} key={study.slide}>
                    <ExplanationBody explanation={study.data} slideNumber={study.slide} />
                  </AskFahhem>
                ) : (
                  <div className="explanation-content" dir="rtl" aria-busy={study.status === 'loading'}>
                    {study.status === 'loading' && <div className="study-loading" role="status"><span className="loading-spinner" aria-hidden="true" />{study.mode === 'explain' ? 'جاري تحليل وشرح السلايد...' : 'جاري بناء أسئلة المراجعة...'}</div>}
                    {study.status === 'success' && <QuestionsBody questions={study.data} onAnswer={recordQuizAnswer} syncNotice={syncNotice} />}
                    {study.status === 'error' && <StudyRequestNotice error={study.error} onRetry={() => requestStudy(slides.find(slide => slide.number === study.slide), study.mode)} />}
                  </div>
                )}
              </section>
            </div>
          )}
          <div className="slide-viewport document-viewer">
            <div className="document-pages">
              {slides.map((slide, index) => (
                <article
                  key={slide.number}
                  className={`document-page ${index === currentIndex ? 'selected' : ''}`}
                  onClick={() => setCurrentIndex(index)}
                  aria-label={`Slide ${slide.number}`}
                >
                  <img className="slide-image" src={slide.image} alt={`Slide ${slide.number}`} />
                  <span className="page-label">{slide.number}</span>
                  <button
                    type="button"
                    className="explain-slide-button"
                    aria-label={`فهمني - Slide ${slide.number}`}
                    aria-haspopup="menu"
                    aria-expanded={selectedSlide?.number === slide.number}
                    aria-controls={selectedSlide?.number === slide.number ? 'slide-study-menu' : undefined}
                    disabled={isLoading || Boolean(study) || examOpen}
                    onClick={(event) => {
                      event.stopPropagation();
                      openSlideOptions(slide, event);
                    }}
                  >
                    <span lang="ar" dir="rtl">فهمني</span>
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>
    );
  }

  function navigateLibrary(open) {
    if (uploadBusy.current || saveBusy.current) return;
    setUploadError('');
    setLibraryOpen(open);
    window.scrollTo({ top: 0 });
  }

  if (account && libraryOpen) return <LectureLibrary account={account} onEngineering={openEngineering} onSignOut={signOutWithPending} onMistakes={openBank} syncNotice={syncNotice} onHome={() => navigateLibrary(false)} onUpload={loadFile} onOpen={openSavedLecture} loading={isLoading} progress={ocrProgress} uploadError={uploadError} />;

  return (
    <main className="home-page" onDragOver={(event) => event.preventDefault()} onDrop={(event) => event.preventDefault()}>
      <header className="home-header">
        <span className="fahhem-wordmark" aria-label="Fahhem">
          FA<span className="accent">HH</span>EM
        </span>
        {account && <AccountMenu account={account} onEngineering={openEngineering} onSignOut={signOutWithPending} onMistakes={openBank} onNavigate={() => navigateLibrary(true)} disabled={isLoading || isSaving} />}
      </header>
      {syncNotice}
      <section className="home-main" aria-labelledby="app-title">
        <h1 id="app-title" className="home-title">
          <span>Don't just read.</span>
          <span className="home-title-accent">Understand.</span>
        </h1>
        <section
          className={`lecture-dropzone${isDragging ? ' is-dragging' : ''}`}
          aria-label="Upload your lecture"
          aria-busy={isLoading}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <span className="home-upload-icon" aria-hidden="true"><span>↑</span></span>
          <h2>Upload your lecture</h2>
          <p className="dropzone-instruction" role="status">
            {isLoading ? `Reading your lecture… ${ocrProgress}%` : isDragging ? 'Drop your file to open it' : 'Drag and drop your file here'}
          </p>
          <button type="button" className="home-choose-file" onClick={() => fileInput.current?.click()} disabled={isLoading}>
            {isLoading ? 'Reading file…' : 'Choose file'}
          </button>
          <input ref={fileInput} type="file" accept="application/pdf,image/png,image/jpeg" aria-label="Choose lecture file" onChange={handleFileChange} disabled={isLoading} />
          <p className="dropzone-formats">PDF, PNG, JPG · Max 25 MB</p>
          {uploadError && <p className="home-upload-error error-message" role="alert" dir="rtl">{uploadError}</p>}
        </section>
      </section>
    </main>
  );
}

export default App;

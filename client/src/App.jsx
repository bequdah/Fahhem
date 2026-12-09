import { useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { extractTextFromImage } from './services/ocrService';

pdfjsLib.GlobalWorkerOptions.workerSrc =
  `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

const MAX_FILE_SIZE = 25 * 1024 * 1024;

async function readPdf(file, onOcrProgress) {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const slides = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    const textContent = await page.getTextContent();
    let text = textContent.items.map((item) => item.str).join(' ').replace(/\s+/g, ' ').trim();
    if (!text) text = await extractTextFromImage(canvas, onOcrProgress);

    slides.push({
      number: pageNumber,
      image: canvas.toDataURL('image/jpeg', 0.85),
      text,
    });
  }

  return slides;
}

async function readImage(file, onOcrProgress) {
  const image = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
    reader.readAsDataURL(file);
  });

  const text = await extractTextFromImage(image, onOcrProgress);
  return [{ number: 1, image, text }];
}

function prepareImageForAI(dataUrl) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const maxWidth = 1400;
      const scale = Math.min(1, maxWidth / image.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.7));
    };
    image.onerror = () => resolve(dataUrl);
    image.src = dataUrl;
  });
}

function ExplanationBody({ explanation }) {
  if (!explanation || typeof explanation === 'string') {
    return <p>{explanation}</p>;
  }

  return (
    <>
      <h1 className="explanation-title">{explanation.title}</h1>
      {explanation.overview && <p className="explanation-overview">{explanation.overview}</p>}
      {explanation.sections?.map((section, sectionIndex) => (
        <section className="explanation-section" key={`${section.heading}-${sectionIndex}`}>
          <h2>{section.heading}</h2>
          <ul>
            {section.bullets?.map((bullet, bulletIndex) => (
              <li key={`${bullet.english}-${bulletIndex}`}>
                <strong dir="ltr">{bullet.english}</strong>
                <span>{bullet.explanation}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function QuestionsBody({ questions }) {
  const [answers, setAnswers] = useState({});

  return (
    <div className="questions-body" dir="ltr">
      <h1 className="explanation-title">Practice Questions</h1>
      {questions.map((item, index) => (
        <article className="question-item" key={`${item.question}-${index}`}>
          <h2><span className="question-number">Q{index + 1}</span>{item.question}</h2>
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
                  key={option}
                  onClick={() => setAnswers((current) => ({ ...current, [index]: optionIndex }))}
                  disabled={answered}
                >
                  {option}
                </button>
              );
            })}
          </div>
          {answers[index] !== undefined && <p className="question-feedback" dir="rtl">{item.explanation}</p>}
        </article>
      ))}
    </div>
  );
}

function App() {
  const [slides, setSlides] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [error, setError] = useState('');
  const [explanation, setExplanation] = useState('');
  const [explainingSlide, setExplainingSlide] = useState(null);
  const [selectedSlide, setSelectedSlide] = useState(null);
  const [questions, setQuestions] = useState(null);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');
    if (file.size > MAX_FILE_SIZE) {
      setError('حجم الملف كبير. الحد الأقصى هو 25MB.');
      return;
    }

    const isPdf = file.type === 'application/pdf';
    const isImage = file.type === 'image/png' || file.type === 'image/jpeg';
    if (!isPdf && !isImage) {
      setError('الرجاء اختيار ملف PDF أو صورة PNG/JPG.');
      return;
    }

    setIsLoading(true);
    try {
      setOcrProgress(0);
      const loadedSlides = isPdf
        ? await readPdf(file, setOcrProgress)
        : await readImage(file, setOcrProgress);
      setSlides(loadedSlides);
      setCurrentIndex(0);
    } catch (loadError) {
      setSlides([]);
      setError(loadError.message || 'تعذر معالجة الملف.');
    } finally {
      setIsLoading(false);
    }
  }

  async function explainSlide(slide) {
    if (explainingSlide !== null) return;
    setExplainingSlide(slide.number);
    setExplanation('');
    setError('');

    try {
      const imageForAI = await prepareImageForAI(slide.image);
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 60000);
      const response = await fetch('/api/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Gemini analyzes the slide visually; extracted text is supplemental context.
        body: JSON.stringify({ text: slide.text, image: imageForAI }),
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'تعذر توليد الشرح.');
      setExplanation(result.explanation);
    } catch (requestError) {
      setError(requestError.name === 'AbortError'
        ? 'تأخر رد Gemini أكثر من دقيقة. تحقق من نافذة السيرفر.'
        : requestError.message || 'تعذر الاتصال بخدمة الشرح.');
    } finally {
      setExplainingSlide(null);
    }
  }

  async function buildQuestions(slide) {
    if (explainingSlide !== null) return;
    setSelectedSlide(null);
    setExplainingSlide(slide.number);
    setExplanation('');
    setQuestions(null);
    setError('');
    try {
      const imageForAI = await prepareImageForAI(slide.image);
      const response = await fetch('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: slide.text, image: imageForAI }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to build questions.');
      setQuestions(result.questions);
    } catch (requestError) {
      setError(requestError.message || 'Unable to build questions.');
    } finally {
      setExplainingSlide(null);
    }
  }

  function openSlideOptions(slide) {
    if (explainingSlide === null) setSelectedSlide(slide);
  }

  if (slides.length > 0) {
    return (
      <main className="reader-page">
        <header className="site-header" aria-label="Fahhem">
          <span className="fahhem-wordmark" aria-label="Fahhem">
            <span>F</span><span>A</span><span className="accent">H</span><span className="accent">H</span><span>E</span><span>M</span>
          </span>
        </header>

        {selectedSlide && (
          <div className="slide-options-backdrop" role="presentation" onClick={() => setSelectedSlide(null)}>
            <section className="slide-options" dir="ltr" role="dialog" aria-modal="true" aria-labelledby="slide-options-title" onClick={(event) => event.stopPropagation()}>
              <button className="close-options" type="button" aria-label="Close" onClick={() => setSelectedSlide(null)}>×</button>
              <p className="options-brand">FA<span>HH</span>EM</p>
              <h2 id="slide-options-title">What would you like to do with this slide?</h2>
              <div className="slide-option-list">
                <button type="button" className="slide-option explain-option" onClick={() => { setSelectedSlide(null); explainSlide(selectedSlide); }}>
                  <strong>Explain Slide</strong>
                  <small>Get a clear and simple explanation of the slide</small>
                </button>
                <button type="button" className="slide-option questions-option" onClick={() => buildQuestions(selectedSlide)}>
                  <strong>Build Questions</strong>
                  <small>Turn the slide content into review questions</small>
                </button>
              </div>
            </section>
          </div>
        )}

        <section className="reader-card" aria-label="Slide viewer">
          {(explanation || questions || error || explainingSlide !== null) && (
            <div className="explanation-backdrop">
              <section className="explanation-modal" aria-live="polite">
                <header className="explanation-header">
                  <div>
                    <p className="explanation-brand">FA<span>HH</span>EM</p>
                    <p className="explanation-label">EXPLANATION</p>
                  </div>
                  <button className="close-explanation" type="button" aria-label="Close explanation" onClick={() => { setExplanation(''); setQuestions(null); setError(''); setExplainingSlide(null); }}>×</button>
                </header>
                <div className="explanation-content" dir="rtl">
                  {!explanation && !questions && !error && <p>جاري تحليل صورة السلايد بواسطة Gemini...</p>}
                  {explanation && <ExplanationBody explanation={explanation} />}
                  {questions && <QuestionsBody questions={questions} />}
                  {error && <p className="error-message">{error}</p>}
                </div>
              </section>
            </div>
          )}
          <div className="slide-viewport document-viewer">
            <div className="document-pages">
              {slides.map((slide, index) => (
                <button
                  key={slide.number}
                  type="button"
                  className={`document-page ${index === currentIndex ? 'selected' : ''}`}
                  onClick={() => setCurrentIndex(index)}
                  aria-label={`حدد السلايد ${slide.number}`}
                >
                  <img className="slide-image" src={slide.image} alt={`Slide ${slide.number}`} />
                  <span className="page-label">{slide.number}</span>
                  <span
                    className="explain-slide-button"
                    role="button"
                    tabIndex="0"
                    aria-disabled={explainingSlide !== null}
                    onClick={(event) => {
                      event.stopPropagation();
                      openSlideOptions(slide);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        event.stopPropagation();
                        openSlideOptions(slide);
                      }
                    }}
                  >
                    <img className="explain-badge-image" src="/fahhamni-badge.png" alt="فهمني" />
                    <span>{explainingSlide === slide.number ? 'جاري الشرح...' : ''}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="page">
      <section className="hero" aria-labelledby="app-title">
        <p className="eyebrow">University study platform</p>
        <h1 id="app-title">Fahhem</h1>
        <p className="intro">
          افهم سلايداتك بطريقة أوضح، خطوة خطوة.
        </p>
        <label className="primary-button upload-button">
          {isLoading ? `جاري قراءة الملف... ${ocrProgress}%` : 'ارفع أول سلايد'}
          <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={handleFileChange} disabled={isLoading} />
        </label>
        {error && <p className="error-message" role="alert">{error}</p>}
      </section>
    </main>
  );
}

export default App;

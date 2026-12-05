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

function App() {
  const [slides, setSlides] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [zoom, setZoom] = useState(1);

  const currentSlide = slides[currentIndex];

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
      setFileName(file.name);
      setZoom(1);
    } catch (loadError) {
      setSlides([]);
      setError(loadError.message || 'تعذر معالجة الملف.');
    } finally {
      setIsLoading(false);
    }
  }

  if (currentSlide) {
    return (
      <main className="reader-page">
        <header className="reader-header">
          <div>
            <p className="eyebrow">Fahhem study reader</p>
            <h1>قارئ السلايدات</h1>
            <p className="file-name">{fileName} · {slides.length} صفحة</p>
          </div>
          <label className="secondary-button">
            ملف جديد
            <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={handleFileChange} />
          </label>
        </header>

        <section className="reader-card" aria-label="Slide viewer">
          <div className="slide-toolbar">
            <span>عرض كامل للمحاضرة · {slides.length} صفحة</span>
            <span>الصفحة المحددة: {currentIndex + 1}</span>
          </div>
          <div className="viewer-controls">
            <span>حجم العرض</span>
            <button type="button" onClick={() => setZoom((value) => Math.max(0.75, value - 0.25))}>−</button>
            <strong>{Math.round(zoom * 100)}%</strong>
            <button type="button" onClick={() => setZoom((value) => Math.min(2, value + 0.25))}>+</button>
            <button type="button" onClick={() => setZoom(1)}>إعادة ضبط</button>
          </div>
          <div className="slide-viewport document-viewer">
            <div className="document-pages" style={{ width: `${zoom * 100}%` }}>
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
                </button>
              ))}
            </div>
          </div>
          <div className="slide-text" dir="auto">
            <strong>النص المستخرج</strong>
            <p>{currentSlide?.text || 'لم يتم العثور على نص قابل للقراءة في الصفحة المحددة.'}</p>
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

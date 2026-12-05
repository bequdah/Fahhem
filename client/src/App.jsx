import { useEffect, useRef, useState } from 'react';
import { TextLayer } from 'pdfjs-dist';
import * as pdfjsLib from 'pdfjs-dist';
import { extractTextFromImage } from './services/ocrService';
import 'pdfjs-dist/web/pdf_viewer.css';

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
      textContent,
      viewport,
    });
  }

  return slides;
}

function SelectableTextLayer({ textContent, viewport }) {
  const layerRef = useRef(null);

  useEffect(() => {
    if (!layerRef.current || !textContent || !viewport) return undefined;

    const layer = new TextLayer({
      textContentSource: textContent,
      container: layerRef.current,
      viewport,
    });

    layer.render().catch(() => {
      layerRef.current.replaceChildren();
    });

    return () => {
      layer.cancel();
      layerRef.current?.replaceChildren();
    };
  }, [textContent, viewport]);

  if (!textContent || !viewport) return null;
  return <div ref={layerRef} className="text-layer" aria-label="نص السلايد القابل للتحديد" />;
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
  const [copiedSlide, setCopiedSlide] = useState(null);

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

  async function copySlideText(slide) {
    if (!slide.text) return;

    try {
      await navigator.clipboard.writeText(slide.text);
      setCopiedSlide(slide.number);
      window.setTimeout(() => setCopiedSlide(null), 1600);
    } catch {
      setError('تعذر نسخ النص.');
    }
  }

  if (slides.length > 0) {
    return (
      <main className="reader-page">
        <header className="site-header" aria-label="Fahhem">
          <span className="fahhem-wordmark" aria-label="Fahhem">
            <span>F</span><span>A</span><span className="accent">H</span><span className="accent">H</span><span>E</span><span>M</span>
          </span>
        </header>

        <section className="reader-card" aria-label="Slide viewer">
          <div className="slide-viewport document-viewer">
            <div className="document-pages">
              {slides.map((slide, index) => (
                <div
                  key={slide.number}
                  role="button"
                  tabIndex="0"
                  className={`document-page ${index === currentIndex ? 'selected' : ''}`}
                  onClick={() => setCurrentIndex(index)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') setCurrentIndex(index);
                  }}
                  aria-label={`حدد السلايد ${slide.number}`}
                >
                  <div className="slide-canvas">
                    <img className="slide-image" src={slide.image} alt={`Slide ${slide.number}`} />
                    <SelectableTextLayer textContent={slide.textContent} viewport={slide.viewport} />
                  </div>
                  <span className="page-label">{slide.number}</span>
                  <span
                    className={`copy-slide-button ${!slide.text ? 'disabled' : ''}`}
                    role="button"
                    tabIndex={slide.text ? 0 : -1}
                    onClick={(event) => {
                      event.stopPropagation();
                      copySlideText(slide);
                    }}
                    onKeyDown={(event) => {
                      if (slide.text && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault();
                        event.stopPropagation();
                        copySlideText(slide);
                      }
                    }}
                    aria-label={slide.text ? `انسخ نص السلايد ${slide.number}` : 'لا يوجد نص للنسخ'}
                  >
                    {copiedSlide === slide.number ? 'تم النسخ' : 'نسخ النص'}
                  </span>
                </div>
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

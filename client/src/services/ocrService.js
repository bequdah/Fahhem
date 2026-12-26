import { createWorker } from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';

const OCR_TIMEOUT_MS = 30000;

export async function extractTextFromImage(image, onProgress) {
  let worker;
  let stopped = false;
  let timer;
  let rejectFailure;
  const failure = new Promise((_, reject) => {
    rejectFailure = reject;
    timer = setTimeout(() => reject(new Error('OCR timed out.')), OCR_TIMEOUT_MS);
  });
  const operation = (async () => {
    worker = await createWorker('ara+eng', 1, {
      workerPath,
      logger: (message) => {
        if (message.status === 'recognizing text' && !stopped && onProgress) {
          onProgress(Math.round(message.progress * 100));
        }
      },
      errorHandler: (error) => rejectFailure(new Error(String(error))),
    });
    // Release a worker that finishes initialization after the timeout.
    if (stopped) { await worker.terminate(); return ''; }
    const result = await worker.recognize(image);
    return result.data.text.replace(/\s+/g, ' ').trim();
  })();
  try {
    return await Promise.race([operation, failure]);
  } finally {
    stopped = true;
    clearTimeout(timer);
    if (worker) await worker.terminate();
  }
}

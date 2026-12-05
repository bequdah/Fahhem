import Tesseract from 'tesseract.js';

export async function extractTextFromImage(image, onProgress) {
  const result = await Tesseract.recognize(image, 'ara+eng', {
    logger: (message) => {
      if (message.status === 'recognizing text' && onProgress) {
        onProgress(Math.round(message.progress * 100));
      }
    },
  });

  return result.data.text.replace(/\s+/g, ' ').trim();
}

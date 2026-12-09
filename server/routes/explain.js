import express from 'express';
import { explainSlide } from '../services/aiService.js';

const router = express.Router();

router.post('/', async (request, response) => {
  const { text, image } = request.body || {};
  console.log(`[explain] request received: text=${Boolean(text)}, image=${Boolean(image)}`);
  if (!image && !text) return response.status(400).json({ error: 'Slide content is required.' });

  try {
    console.log('[explain] calling Gemini');
    const timeout = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Gemini request timed out after 45 seconds.')), 45000);
    });
    const explanation = await Promise.race([explainSlide({ text, image }), timeout]);
    console.log(`[explain] Gemini response received: ${JSON.stringify(explanation).length} chars`);
    return response.json({ explanation });
  } catch (error) {
    console.error('Explain slide error:', error.message || error);
    return response.status(500).json({ error: error.message || 'Explanation failed.' });
  }
});

export default router;

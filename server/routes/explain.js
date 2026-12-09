import express from 'express';
import { explainSlide } from '../services/aiService.js';

const router = express.Router();

router.post('/', async (request, response) => {
  const { text, image } = request.body || {};
  if (!image && !text) return response.status(400).json({ error: 'Slide content is required.' });

  try {
    return response.json({ explanation: await explainSlide({ text, image }) });
  } catch (error) {
    console.error('Explain slide error:', error);
    return response.status(500).json({ error: error.message || 'Explanation failed.' });
  }
});

export default router;

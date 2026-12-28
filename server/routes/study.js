import express from 'express';
import { buildAudio } from '../services/audioService.js';
import { askSlide, buildExam, studySlide, StudyError } from '../services/aiService.js';

const router = express.Router();

function route(mode, responseField) {
  return async (request, response) => {
    const controller = new AbortController();
    const cancel = () => { if (!response.writableEnded) controller.abort(); };
    response.on('close', cancel);
    try {
      if (mode === 'ask') {
        const answer = await askSlide(request.body || {}, controller.signal);
        if (!controller.signal.aborted) response.json(answer);
      } else {
        const { data, cache } = await (mode === 'audio' ? buildAudio(request.body || {}, controller.signal, request.accountId) : mode === 'exam' ? buildExam(request.body || {}, controller.signal, request.accountId) : studySlide(mode, request.body || {}, controller.signal, request.accountId));
        if (!controller.signal.aborted) {
          response.set('X-Fahhem-Cache', cache);
          response.json({ [responseField]: data });
        }
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof StudyError) return response.status(error.status).json({ error: error.message });
      console.error('Unexpected study error:', error.name);
      response.status(500).json({ error: 'حدث خطأ غير متوقع. حاول مرة ثانية.' });
    } finally {
      response.off('close', cancel);
    }
  };
}

router.post('/explain', route('explain', 'explanation'));
router.post('/questions', route('questions', 'questions'));
router.post('/ask', route('ask'));
router.post('/exam', route('exam', 'questions'));
router.post('/audio', route('audio', 'audio'));

export default router;

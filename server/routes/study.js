import express from 'express';
import { askSlide, buildExam, studySlide, StudyError } from '../services/aiService.js';

const router = express.Router();

function route(mode, responseField) {
  return async (request, response) => {
    const started = performance.now();
    const prepare = request.get('X-Fahhem-Prepare-Ms');
    const prepareMs = /^\d{1,6}$/.test(prepare || '') ? Number(prepare) : null;
    console.log(`[PERF] mode=${mode} phase=route_start${prepareMs === null ? '' : ` client_reported_prepare_ms=${prepareMs}`}`);
    const controller = new AbortController();
    const cancel = () => { if (!response.writableEnded) controller.abort(); };
    response.on('close', cancel);
    try {
      if (mode === 'ask') {
        const answer = await askSlide(request.body || {}, controller.signal);
        if (!controller.signal.aborted) response.json(answer);
      } else {
        // Audio-specific server code is loaded only by the audio route.
        const task = mode === 'audio' ? (await import('../services/audioService.js')).buildAudio
          : mode === 'exam' ? buildExam : null;
        const { data, cache } = await (task ? task(request.body || {}, controller.signal, request.accountId)
          : studySlide(mode, request.body || {}, controller.signal, request.accountId));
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
      console.log(`[PERF] mode=${mode} phase=route_end duration_ms=${Math.round(performance.now() - started)} status=${controller.signal.aborted ? 'cancelled' : response.statusCode}`);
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

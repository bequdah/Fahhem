import express from 'express';
import { askSlide, buildExam, studySlide, StudyError } from '../services/aiService.js';

import { RateLimitError, sendRateLimit } from '../services/rateLimit.js';

function route(mode, responseField, limiter) {
  return async (request, response) => {
    const started = performance.now();
    const prepare = request.get('X-Fahhem-Prepare-Ms');
    const prepareMs = /^\d{1,6}$/.test(prepare || '') ? Number(prepare) : null;
    console.log(`[PERF] mode=${mode} phase=route_start${prepareMs === null ? '' : ` client_reported_prepare_ms=${prepareMs}`}`);
    const controller = new AbortController();
    const cancel = () => { if (!response.writableEnded) controller.abort(); };
    response.on('close', cancel);
    const beforeGenerate = limiter ? () => limiter.consume(request.accountId, mode) : undefined;
    try {
      if (mode === 'ask') {
        const answer = await askSlide(request.body || {}, controller.signal, beforeGenerate);
        if (!controller.signal.aborted) response.json(answer);
      } else {
        // Audio-specific server code is loaded only by the audio route.
        const task = mode === 'audio' ? (await import('../services/audioService.js')).buildAudio
          : mode === 'exam' ? buildExam : null;
        const { data, cache } = await (task ? task(request.body || {}, controller.signal, request.accountId, beforeGenerate)
          : studySlide(mode, request.body || {}, controller.signal, request.accountId, beforeGenerate));
        if (!controller.signal.aborted) {
          response.set('X-Fahhem-Cache', cache);
          response.json({ [responseField]: data });
        }
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof RateLimitError) return sendRateLimit(response, error);
      if (error instanceof StudyError) return response.status(error.status).json({ error: error.message });
      console.error('Unexpected study error:', error.name);
      response.status(500).json({ error: 'حدث خطأ غير متوقع. حاول مرة ثانية.' });
    } finally {
      console.log(`[PERF] mode=${mode} phase=route_end duration_ms=${Math.round(performance.now() - started)} status=${controller.signal.aborted ? 'cancelled' : response.statusCode}`);
      response.off('close', cancel);
    }
  };
}

export function createStudyRouter(limiter) {
  const router = express.Router();
  router.post('/explain', route('explain', 'explanation', limiter));
  router.post('/questions', route('questions', 'questions', limiter));
  router.post('/ask', route('ask', undefined, limiter));
  router.post('/exam', route('exam', 'questions', limiter));
  router.post('/audio', route('audio', 'audio', limiter));
  return router;
}

// Existing isolated service tests use this router without production middleware.
export default createStudyRouter();

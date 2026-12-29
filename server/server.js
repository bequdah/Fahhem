import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { createStudyRouter } from './routes/study.js';
import { createRateLimiter, studyRequestLimit } from './services/rateLimit.js';
import { createAdminRouter } from './routes/admin.js';
import { accountSettings, requireAccount } from './services/auth.js';
import { cloudCacheSettings } from './services/cloudStudyCache.js';

const app = express();
const port = process.env.PORT || 3000;

const accounts = accountSettings();
const cloudCache = cloudCacheSettings();
const verifyAccount = requireAccount(accounts);
const rateLimiter = createRateLimiter();
app.use(cors({ ...(accounts.origins.length ? { origin: accounts.origins } : {}), exposedHeaders: ['Retry-After', 'X-Fahhem-Cache'] }));
app.use('/api', (request, response, next) => {
  if (request.method === 'GET' && request.path === '/health') return next();
  const started = performance.now();
  return verifyAccount(request, response, () => {
    if (request.path === '/explain' || request.path === '/audio') {
      console.log(`[PERF] mode=${request.path.slice(1)} phase=auth duration_ms=${Math.round(performance.now() - started)}`);
    }
    next();
  });
});
app.use('/api', studyRequestLimit(rateLimiter));
app.use(express.json({ limit: '15mb' }));
app.use('/api/admin', createAdminRouter());
app.use('/api', createStudyRouter(rateLimiter));

app.get('/api/health', (_request, response) => {
  response.json({ service: 'fahhem-api', status: 'ok', cacheBackend: cloudCache ? 'supabase' : 'local' });
});

app.use((error, _request, response, _next) => {
  if (error.type === 'entity.too.large') return response.status(413).json({ error: 'صورة السلايد أكبر من الحد المسموح.' });
  if (error.type === 'entity.parse.failed') return response.status(400).json({ error: 'الطلب غير صالح.' });
  console.error('Unexpected API error:', error.name);
  response.status(500).json({ error: 'حدث خطأ غير متوقع. حاول مرة ثانية.' });
});

const server = app.listen(port, () => {
  console.log(`Fahhem API listening on http://localhost:${server.address().port}`);
});

import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import studyRouter from './routes/study.js';

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use('/api', studyRouter);

app.get('/api/health', (_request, response) => {
  response.json({ service: 'fahhem-api', status: 'ok' });
});

app.use((error, _request, response, _next) => {
  if (error.type === 'entity.too.large') return response.status(413).json({ error: 'صورة السلايد أكبر من الحد المسموح.' });
  if (error.type === 'entity.parse.failed') return response.status(400).json({ error: 'الطلب غير صالح.' });
  console.error('Unexpected API error:', error.name);
  response.status(500).json({ error: 'حدث خطأ غير متوقع. حاول مرة ثانية.' });
});

app.listen(port, () => {
  console.log(`Fahhem API listening on http://localhost:${port}`);
});

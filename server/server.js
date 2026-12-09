import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import explainRouter from './routes/explain.js';

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use('/api/explain', explainRouter);

app.get('/api/health', (_request, response) => {
  response.json({ service: 'fahhem-api', status: 'ok' });
});

app.listen(port, () => {
  console.log(`Fahhem API listening on http://localhost:${port}`);
});

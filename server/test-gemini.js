import 'dotenv/config';
import { getGeminiModel } from './services/aiService.js';

const mode = process.argv[2];
if (mode && !['explain', 'questions', 'ask'].includes(mode)) {
  console.error('Usage: node test-gemini.js [explain|questions|ask]');
  process.exit(1);
}
const model = getGeminiModel(mode);
const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.error('GEMINI_API_KEY is missing from server/.env');
  process.exit(1);
}

const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

console.log(`Testing Gemini model: ${model}${mode ? ` (mode: ${mode})` : ''}`);

try {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { text: 'احكِ معي بالعربية. قل باختصار ماذا ترى في هذه الصورة، وإذا كانت الصورة غير واضحة قل ذلك.' },
          {
            inline_data: {
              mime_type: 'image/png',
              data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
            },
          },
        ],
      }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 100 },
    }),
    signal: AbortSignal.timeout(30000),
  });

  const result = await response.json();
  if (!response.ok) {
    console.error(`Gemini returned HTTP ${response.status}`);
    console.error(result.error?.message || result);
    process.exit(1);
  }

  const answer = result.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();

  console.log('Gemini reply:');
  console.log(answer || '(empty response)');
} catch (error) {
  console.error('Gemini test failed:', error.message || error);
  process.exit(1);
}

import 'dotenv/config';

const model = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.error('GEMINI_API_KEY is missing from server/.env');
  process.exit(1);
}

const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

console.log(`Testing Gemini model: ${model}`);

try {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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

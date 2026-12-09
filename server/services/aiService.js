const modelName = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

export async function explainSlide({ text, image }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured on the server.');

  console.log(`[explain] model=${modelName}`);
  const parts = [{
    text: `Explain this university lecture slide in natural Jordanian Arabic. Keep important English technical terms. Use only information supported by the slide. Organize the answer with a short title, overview, and clear sections.\n\nExtracted text:\n${text || '(No text was extracted; rely on the image.)'}`,
  }];

  if (image?.startsWith('data:image/')) {
    const [header, data] = image.split(',');
    parts.push({ inline_data: { mime_type: header.match(/data:(.*);base64/)?.[1] || 'image/jpeg', data } });
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 1200 },
      }),
      signal: AbortSignal.timeout(40000),
    },
  );

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error?.message || `Gemini request failed with status ${response.status}.`);
  }

  return result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim()
    || 'لم يتم توليد شرح للسلايد.';
}

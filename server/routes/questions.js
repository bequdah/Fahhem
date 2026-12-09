import express from 'express';

const router = express.Router();
const modelName = process.env.GEMINI_MODEL || 'gemini-3.6-flash';

router.post('/', async (request, response) => {
  const { text, image } = request.body || {};
  if (!image && !text) return response.status(400).json({ error: 'Slide content is required.' });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return response.status(500).json({ error: 'GEMINI_API_KEY is not configured.' });

  const parts = [{
    text: `You are Fahhem, an expert university exam tutor. Analyze the attached lecture slide and create useful study questions from its actual content. Read the image carefully and cover the important definitions, concepts, facts, relationships, tables, and diagrams. Do not invent information.\n\nReturn ONLY valid JSON with exactly this shape:\n{"questions":[{"question":"clear English question","options":["option A","option B","option C","option D"],"correctAnswer":0,"explanation":"short explanation in natural Jordanian Arabic"}]}\n\nRules:\n- Create 3 to 5 questions depending on how much content is visible.\n- Every question must have exactly 4 options.\n- correctAnswer must be a number from 0 to 3.\n- Questions and options must be in English.\n- The explanation must be in clear Jordanian Arabic.\n- Questions must test understanding, not only memorization.\n- Return JSON only: no Markdown, no # headings, no extra text.\n\nSupplemental extracted text:\n${text || '(No extracted text; rely on the image.)'}`,
  }];

  if (image?.startsWith('data:image/')) {
    const [header, data] = image.split(',');
    parts.push({ inline_data: { mime_type: header.match(/data:(.*);base64/)?.[1] || 'image/jpeg', data } });
  }

  try {
    const apiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 2200, responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(60000),
    });

    const result = await apiResponse.json();
    if (!apiResponse.ok) throw new Error(result.error?.message || `Gemini request failed with status ${apiResponse.status}.`);
    const raw = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim() || '{}';
    const match = raw.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : raw);
    return response.json({ questions: Array.isArray(parsed.questions) ? parsed.questions : [] });
  } catch (error) {
    console.error('Build questions error:', error.message || error);
    return response.status(500).json({ error: error.message || 'Question generation failed.' });
  }
});

export default router;

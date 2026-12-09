const modelName = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

export async function explainSlide({ text, image }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured on the server.');

  console.log(`[explain] model=${modelName}`);
  const parts = [{
    text: `Analyze the attached university lecture slide as a multimodal AI. Read the slide image yourself, including headings, bullets, tables, diagrams, labels, and relationships between visual elements. Explain it in natural Jordanian Arabic while keeping important English technical terms. Use only information supported by the slide.\n\nReturn ONLY valid JSON in exactly this shape, with no markdown fences and no extra text:\n{"title":"short topic title","overview":"short Jordanian Arabic overview","sections":[{"heading":"section heading","bullets":[{"english":"original English point or key term","explanation":"clear Jordanian Arabic explanation"}]}]}\n\nRules: Include every important point from the slide. Start each bullet with the original English wording in the english field, then explain its meaning in natural Jordanian Arabic in the explanation field. Explain the logic of diagrams, tables, and visual relationships instead of merely describing their layout. The extracted text below is supplemental and may be incomplete; prioritize what is visible in the image.\n\nSupplemental extracted text:\n${text || '(No extracted text; read the image directly.)'}`,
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

  const rawText = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
  if (!rawText) return { title: 'Slide Explanation', overview: 'لم يتم توليد شرح للسلايد.', sections: [] };

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  try {
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);
    return {
      title: parsed.title || 'Slide Explanation',
      overview: parsed.overview || '',
      sections: Array.isArray(parsed.sections) ? parsed.sections : [],
    };
  } catch {
    return { title: 'Slide Explanation', overview: rawText, sections: [] };
  }
}

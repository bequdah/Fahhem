const modelName = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

export async function explainSlide({ text, image }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured on the server.');

  console.log(`[explain] model=${modelName}`);
  const parts = [{
    text: `You are Fahhem, a university tutor following the same structured explanation style as SlideMate. Analyze the attached slide image directly. Read ALL visible content: the title, every bullet, definitions, labels, tables, diagrams, and important small text. Do not give a generic summary and do not skip content.\n\nYour job is to teach the student: for every important English point visible on the slide, copy its exact or near-exact English wording, then explain what it means in natural Jordanian Arabic. For diagrams and tables, explain the actual logic and takeaway. Do not describe the UI or say that you are looking at a slide. Do not start with filler such as "هذا السلايد" or "إليك شرح".\n\nReturn ONLY valid JSON. Do not use Markdown, headings with #, separators, or any text outside the JSON. Use exactly this shape:\n{"title":"the slide topic","overview":"a concise Jordanian Arabic explanation of the main idea","sections":[{"heading":"a useful topic heading","bullets":[{"english":"the original English point","explanation":"the detailed Jordanian Arabic explanation"}]}]}\n\nRules: preserve the order of the slide; include every important point; use multiple sections when needed; keep technical English terms; make explanations educational and concrete; never invent information not supported by the image or extracted text.\n\nExtracted text is supplemental context and may be incomplete:\n${text || '(No extracted text; rely on the image.)'}`,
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
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 2500,
          responseMimeType: 'application/json',
        },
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

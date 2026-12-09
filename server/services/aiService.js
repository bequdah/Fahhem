import { GoogleGenAI } from '@google/genai';

const modelName = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

export async function explainSlide({ text, image }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured on the server.');

  console.log(`[explain] model=${modelName}`);
  const ai = new GoogleGenAI({ apiKey });
  const parts = [{
    text: `Explain this university lecture slide in natural Jordanian Arabic. Keep important English technical terms. Use only information supported by the slide. Organize the answer with a short title, overview, and clear sections.\n\nExtracted text:\n${text || '(No text was extracted; rely on the image.)'}`,
  }];

  if (image?.startsWith('data:image/')) {
    const [header, data] = image.split(',');
    parts.push({ inlineData: { mimeType: header.match(/data:(.*);base64/)?.[1] || 'image/jpeg', data } });
  }

  const response = await ai.models.generateContent({ model: modelName, contents: [{ role: 'user', parts }] });
  return response.text?.trim() || 'لم يتم توليد شرح للسلايد.';
}

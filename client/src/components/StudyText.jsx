import { markStudyMath } from "./studyMath.js";
import { lazy, Suspense } from 'react';

// Load the math engine only when a study response actually contains math.
const Formula = lazy(() => import('./MathFormula'));

// Parse only explicit math delimiters. Do not infer the meaning or placement of
// an ambiguous underscore or caret in ordinary text.
const mathPattern = /(?<!\\)(\\\([\s\S]*?(?<!\\)\\\)|\\\[[\s\S]*?(?<!\\)\\\])/g;
const englishPattern = /([A-Za-z0-9]+(?:[ \t./_‑–-]+[A-Za-z0-9]+)*(?:\+\+|#)?)/g;

export default function StudyText({ text, highlightEnglish = false }) {
  return markStudyMath(text).split(mathPattern).map((part, index) => {
    if (index % 2 === 1) {
      return (
        <Suspense key={index} fallback={<bdi dir="ltr" aria-label="Formatting equation">…</bdi>}>
          <Formula source={part.slice(2, -2)} display={part.startsWith('\\[')} />
        </Suspense>
      );
    }
    if (!highlightEnglish) return part;
    return part.split(englishPattern).map((word, wordIndex) =>
      /[A-Za-z]/.test(word)
        ? <bdi className="inline-english" dir="ltr" key={`${index}:${wordIndex}`}>{word}</bdi>
        : word
    );
  });
}

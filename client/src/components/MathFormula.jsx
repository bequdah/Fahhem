import katex from 'katex';
import 'katex/dist/katex.min.css';

export default function Formula({ source, display }) {
  let html;
  try {
    html = katex.renderToString(source, {
      displayMode: display,
      output: 'htmlAndMathml',
      throwOnError: true,
      trust: false,
      strict: 'ignore',
      maxExpand: 100,
      maxSize: 20,
    });
  } catch {
    // Preserve the source safely if unsupported; never guess mathematical notation.
    return <bdi className="math-fragment math-fallback" dir="ltr" title="Formula could not be formatted">{source}</bdi>;
  }

  return (
    <bdi
      className={`math-fragment${display ? ' math-display' : ''}`}
      dir="ltr"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

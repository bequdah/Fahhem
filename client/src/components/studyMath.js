// Recover unmarked set notation in older explanations without interpreting
// arbitrary identifiers, code, or prose as TeX.
const atom = String.raw`(?:[A-Za-z](?:[_^](?:\{[A-Za-z0-9]+\}|\d+))*|\d+)`;
const operator = String.raw`(?:\\(?:subseteq|supseteq|subset|supset|cup|cap|in|notin|leq|geq|neq)\b|[=+∪∩⊆⊇])`;
const chain = term => String.raw`${term}(?:[ \t]*${operator}[ \t]*${term})*`;
const term = String.raw`(?:[A-Za-z]?\(${chain(atom)}\)|${atom})`;
const bare = new RegExp(String.raw`(?<![\w\\])${chain(term)}(?!\w)`, 'g');
const protectedText = /(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|```[\s\S]*?```|`[^`\n]*`)/g;

export function markStudyMath(text) {
  return text.split(protectedText).map((part, i) => i % 2 ? part :
    part.replace(bare, value => /\\|[_^]\{|[∪∩⊆⊇]/.test(value)
      ? '\\(' + value + '\\)' : value)
  ).join('');
}

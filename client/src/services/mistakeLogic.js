async function digest(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
}
export async function fingerprintFile(file) {
  return digest(await file.arrayBuffer());
}
const normalize = text => text.normalize('NFC').trim().replace(/\s+/g, ' ');

export async function makeAttempt(lecture, item, slide, selected, source, eventId = crypto.randomUUID()) {
  if (!lecture || !/^[0-9a-f]{64}$/.test(lecture.fingerprint) || !Number.isInteger(slide) || slide < 1 ||
      typeof item.question !== 'string' || !item.question.trim() || !Array.isArray(item.options) ||
      item.options.length !== 4 || !item.options.every(option => typeof option === 'string' && option.trim()) ||
      !Number.isInteger(item.correctAnswer) || item.correctAnswer < 0 || item.correctAnswer > 3 ||
      (selected != null && (!Number.isInteger(selected) || selected < 0 || selected > 3))) {
    throw new Error('Invalid study question.');
  }
  const choices = item.options.map(normalize);
  const identity = [lecture.fingerprint, slide, normalize(item.question), [...choices].sort(), choices[item.correctAnswer]];
  return {
    event_id: eventId, question_hash: await digest(new TextEncoder().encode(JSON.stringify(identity))),
    lecture_fingerprint: lecture.fingerprint, lecture_name: lecture.name.slice(0,255),
    source_slide: slide, question: item.question, options: item.options,
    correct_answer: item.correctAnswer, selected_answer: selected ?? null,
    explanation: item.explanation || '', source,
  };
}

export function retryAttempt(row, selected, eventId = crypto.randomUUID()) {
  return {
    event_id: eventId, question_hash: row.question_hash,
    lecture_fingerprint: row.lecture_fingerprint, lecture_name: row.lecture_name,
    source_slide: row.source_slide, question: row.question, options: row.options,
    correct_answer: row.correct_answer, selected_answer: selected,
    explanation: row.explanation, source: 'practice',
  };
}
export function filterMistakes(rows, lecture, status) {
  return rows.filter(row => (lecture === 'all' || row.lecture_fingerprint === lecture) &&
    (status === 'all' || row.corrected === (status === 'corrected')));
}

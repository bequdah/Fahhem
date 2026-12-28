import { supabase } from './supabase';

export async function recordAttempts(userId, events) {
  const { error } = await supabase.rpc('record_study_attempts', { p_user_id: userId, p_events: events });
  if (error) throw new Error(error.message);
}
export async function listMistakes(userId) {
  const rows = [];
  const pageSize = 500;
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await supabase.from('study_mistakes').select('*')
      .eq('user_id', userId).order('updated_at', { ascending: false }).order('question_hash')
      .range(start, start + pageSize - 1);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}
export async function deleteMistake(userId, row) {
  const { error } = await supabase.from('study_mistakes').delete().eq('user_id', userId).eq('question_hash', row.question_hash);
  if (error) throw new Error(error.message);
}

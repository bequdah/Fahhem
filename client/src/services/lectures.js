import { supabase } from './supabase';

const bucket = 'lecture-files';
const fields = 'id,file_name,mime_type,file_size,slide_count,status,storage_path,created_at,file_fingerprint';
function fail(error, fallback) {
  if (error) throw new Error(error.message || fallback);
}

export async function listLectures(userId) {
  const { data, error } = await supabase.from('lectures').select(fields).eq('user_id', userId).order('created_at', { ascending: false });
  fail(error, 'Could not load lectures.');
  return data || [];
}

export async function saveLecture(file, slideCount, fingerprint) {
  const id = crypto.randomUUID();
  const metadata = { id, file_name: file.name, mime_type: file.type, file_size: file.size, slide_count: slideCount, file_fingerprint: fingerprint };
  const { data: row, error } = await supabase.from('lectures').insert(metadata).select(fields).single();
  fail(error, 'Could not create lecture.');
  try {
    const { error: uploadError } = await supabase.storage.from(bucket).upload(row.storage_path, file, { contentType: file.type, upsert: false });
    fail(uploadError, 'Could not upload lecture.');
    const { data, error: updateError } = await supabase.from('lectures').update({ status: 'ready' }).eq('id', id).select(fields).single();
    fail(updateError, 'Could not finish saving lecture.');
    return data;
  } catch (saveError) {
    // If a response was lost after marking it ready, keep the completed file.
    // Otherwise clean up only when the row is confirmed to be incomplete.
    try {
      const { data: current, error: checkError } = await supabase.from('lectures').select(fields).eq('id', id).maybeSingle();
      if (!checkError && current?.status === 'ready') return current;
      if (!checkError && current?.status === 'uploading') await deleteLecture(current);
    } catch {
      // An incomplete upload remains visible in the library and may be removed there.
    }
    throw saveError;
  }
}

export async function downloadLecture(lecture) {
  if (lecture.status !== 'ready') throw new Error('This upload is incomplete.');
  const { data, error } = await supabase.storage.from(bucket).download(lecture.storage_path);
  fail(error, 'Could not open lecture.');
  return new File([data], lecture.file_name, { type: lecture.mime_type });
}

export async function deleteLecture(lecture) {
  const { error: storageError } = await supabase.storage.from(bucket).remove([lecture.storage_path]);
  fail(storageError, 'Could not delete lecture file.');
  const { error } = await supabase.from('lectures').delete().eq('id', lecture.id);
  fail(error, 'Could not delete lecture entry.');
}

export async function setLectureFingerprint(lectureId, fingerprint) {
  const { error } = await supabase.from('lectures').update({ file_fingerprint: fingerprint }).eq('id', lectureId);
  fail(error, 'Could not link lecture.');
}

export async function findLectureByFingerprint(userId, fingerprint) {
  const { data, error } = await supabase.from('lectures').select(fields).eq('user_id', userId)
    .eq('file_fingerprint', fingerprint).eq('status', 'ready').limit(1);
  fail(error, 'Could not find lecture.');
  return data?.[0] || null;
}

import { supabase } from './supabase';

const apiOrigin = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export async function apiFetch(path, options = {}) {
  if (!path.startsWith('/api/')) throw new Error('Invalid API path');
  const headers = new Headers(options.headers);
  if (supabase) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) throw new Error('انتهت جلسة الدخول. سجّل دخول مرة ثانية.');
    headers.set('Authorization', `Bearer ${data.session.access_token}`);
  }
  options.signal?.throwIfAborted();
  return fetch(`${apiOrigin}${path}`, { ...options, headers });
}

// Cache rows are accessible only to the server's Supabase secret API key.
const MAX_BYTES = 1024 * 1024;
const MODES = new Set(['explain', 'questions', 'exam']);

export function cloudCacheSettings(env = process.env) {
  const backend = env.FAHHEM_CACHE_BACKEND?.trim() || 'local';
  if (backend === 'local') return null;
  if (backend !== 'supabase') throw new Error('Invalid FAHHEM_CACHE_BACKEND.');
  const secret = env.SUPABASE_CACHE_SECRET_KEY?.trim();
  const url = env.SUPABASE_URL?.trim();
  if (!url || !secret?.startsWith('sb_secret_') || !env.SUPABASE_PUBLISHABLE_KEY?.trim()) {
    throw new Error('Cloud cache requires Supabase URL, publishable key and server-only secret key.');
  }
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
    throw new Error('Cloud cache requires the HTTPS Supabase project origin.');
  }
  return { url: parsed.origin, secret };
}

export function cloudStudyCache(settings, ownerId, mode, key) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ownerId) ||
      !/^[a-f0-9]{64}$/.test(key) || !MODES.has(mode)) {
    throw new Error('Invalid cloud cache scope.');
  }
  const endpoint = new URL('/rest/v1/study_cache', settings.url);
  const headers = { apikey: settings.secret };
  const requestOptions = signal => ({
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(5000)]) : AbortSignal.timeout(5000),
    redirect: 'error',
  });

  return {
    // Include the owner and mode in the query even though the hash is already scoped.
    id: `supabase:${settings.url}:${ownerId}:${mode}:${key}`,
    async read(validate, signal) {
      const url = new URL(endpoint);
      url.search = new URLSearchParams({ user_id: `eq.${ownerId}`, cache_key: `eq.${key}`, mode: `eq.${mode}`, select: 'result', limit: '1' });
      try {
        const response = await fetch(url.href, { headers, ...requestOptions(signal) });
        if (!response.ok) {
          console.warn('[CLOUD CACHE] Read HTTP status:', response.status);
          return null;
        }
        const rows = await response.json();
        if (!Array.isArray(rows) || !rows.length) return null;
        const data = rows[0]?.result;
        if (data == null || Buffer.byteLength(JSON.stringify(data)) > MAX_BYTES) return null;
        return validate(data) ?? null;
      } catch (error) {
        signal?.throwIfAborted();
        console.warn('[CLOUD CACHE] Read failed:', error.name);
        return null;
      }
    },
    async write(data) {
      try {
        if (Buffer.byteLength(JSON.stringify(data)) > MAX_BYTES) {
          console.warn('[CLOUD CACHE] Result too large to persist.');
          return;
        }
        const url = new URL(endpoint);
        url.searchParams.set('on_conflict', 'user_id,cache_key');
        const response = await fetch(url.href, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ user_id: ownerId, cache_key: key, mode, result: data }),
          ...requestOptions(),
        });
        if (!response.ok) {
          console.warn('[CLOUD CACHE] Write HTTP status:', response.status);
          return;
        }
        console.log(`[CLOUD CACHE SAVED] ${mode} ${key.slice(0, 12)}`);
      } catch (error) {
        // A complete Gemini response remains usable if persistence is temporarily unavailable.
        console.warn('[CLOUD CACHE] Write failed:', error.name);
      }
    },
  };
}

// One private object contains both the WAV and its transcript, preventing partial cache entries.
export const MAX_AUDIO_CACHE_BYTES = 8 * 1024 * 1024;
export function cloudAudioCache(settings, ownerId, key) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ownerId) ||
      !/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid audio cache scope.');
  const path = '/storage/v1/object/';
  const object = `fahhem-audio-cache/${ownerId}/${key}.json`;
  const headers = { apikey: settings.secret };
  return {
    id: `supabase:${settings.url}:${object}`,
    async read(validate, signal) {
      try {
        const response = await fetch(new URL(path + 'authenticated/' + object, settings.url).href, {
          headers, redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          if (![400, 404].includes(response.status)) console.warn('[AUDIO CACHE] Read HTTP status:', response.status);
          return null;
        }
        if (Number(response.headers.get('content-length')) > MAX_AUDIO_CACHE_BYTES) return null;
        const raw = await response.text();
        if (Buffer.byteLength(raw) > MAX_AUDIO_CACHE_BYTES) return null;
        return validate(JSON.parse(raw));
      } catch (error) {
        signal?.throwIfAborted();
        console.warn('[AUDIO CACHE] Read failed:', error.name);
        return null;
      }
    },
    async write(data) {
      try {
        const body = JSON.stringify(data);
        if (Buffer.byteLength(body) > MAX_AUDIO_CACHE_BYTES) return;
        const response = await fetch(new URL(path + object, settings.url).href, {
          method: 'POST', headers: { ...headers, 'Content-Type': 'application/json', 'x-upsert': 'true' },
          body, redirect: 'error', signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) console.warn('[AUDIO CACHE] Write HTTP status:', response.status);
        else console.log(`[CLOUD CACHE SAVED] audio ${key.slice(0, 12)}`);
      } catch (error) { console.warn('[AUDIO CACHE] Write failed:', error.name); }
    },
  };
}

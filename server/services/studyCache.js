import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cloudCacheSettings, cloudStudyCache, cloudAudioCache, MAX_AUDIO_CACHE_BYTES } from './cloudStudyCache.js';

const defaultDirectory = fileURLToPath(new URL('../cache/', import.meta.url));
const MAX_ENTRIES = 500;
const MAX_ENTRY_BYTES = 1024 * 1024;
const pending = new Map();

// The image is the primary study material. Page number, filename, model and OCR
// fluctuations do not invalidate an identical rendered image. Prompt/schema changes do.
export function studyCacheKey({ mode, instruction, schema, image, context = [] }) {
  const hash = createHash('sha256')
    .update(JSON.stringify({ version: 1, mode, instruction, schema, mimeType: image.mime_type }))
    .update('\0')
    .update(Buffer.from(image.data, 'base64'));
  // Include the ordered candidate window, even if the model only needs its inner ring.
  // Relative offsets avoid tying reusable explanations to absolute page numbers.
  for (const { offset, image: neighbor } of context) {
    hash.update('\0').update(JSON.stringify({
      offset, mimeType: neighbor.mime_type,
      digest: createHash('sha256').update(Buffer.from(neighbor.data, 'base64')).digest('hex'),
    }));
  }
  return hash.digest('hex');
}

async function readEntry(path, validate, maxBytes) {
  try {
    if ((await stat(path)).size > maxBytes) return null;
    const entry = JSON.parse(await readFile(path, 'utf8'));
    return validate(entry.data);
  } catch {
    // Missing, unreadable or malformed cache entries are misses, not API failures.
    return null;
  }
}

async function prune(directory, maxEntries) {
  const names = (await readdir(directory)).filter(name => /^[0-9a-f]{64}\.json$/.test(name));
  if (names.length <= maxEntries) return;
  const files = await Promise.all(names.map(async name => {
    const path = join(directory, name);
    const info = await stat(path).catch(() => null);
    return info && { path, modified: info.mtimeMs };
  }));
  const sorted = files.filter(Boolean).sort((a, b) => a.modified - b.modified);
  await Promise.all(sorted.slice(0, Math.max(0, sorted.length - maxEntries)).map(file => rm(file.path, { force: true })));
}

async function writeEntry(directory, path, data, maxBytes, maxEntries) {
  const temporary = join(directory, `.${randomUUID()}.tmp`);
  try {
    const contents = JSON.stringify({ createdAt: new Date().toISOString(), data });
    if (Buffer.byteLength(contents) > maxBytes) return;
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(temporary, contents, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    await rename(temporary, path);
    await prune(directory, maxEntries);
  } catch (error) {
    console.warn('[CACHE] Could not save result:', error.code || error.name);
  } finally {
    await rm(temporary, { force: true }).catch(() => {});
  }
}

function waitFor(entry, id, signal) {
  return new Promise((resolve, reject) => {
    entry.waiters++;
    let released = false;
    const release = () => {
      if (released) return false;
      released = true;
      entry.waiters--;
      signal?.removeEventListener('abort', abort);
      return true;
    };
    function abort() {
      if (!release()) return;
      if (!entry.waiters && !entry.completed) {
        entry.controller.abort();
        if (pending.get(id) === entry) pending.delete(id);
      }
      reject(signal.reason);
    }
    entry.promise.then(
      data => { if (release()) resolve(data); },
      error => { if (release()) reject(error); },
    );
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });
}

export async function getOrCreateStudy({ key, ownerId, mode, validate, generate, signal, beforeGenerate }) {
  // Only verified server-side identities scope the cache; guest keys stay unchanged.
  if (ownerId) key = createHash('sha256').update(JSON.stringify([ownerId, key])).digest('hex');
  signal?.throwIfAborted();
  const audio = mode === 'audio';
  const maxBytes = audio ? MAX_AUDIO_CACHE_BYTES : MAX_ENTRY_BYTES;
  const maxEntries = audio ? 30 : MAX_ENTRIES;
  const directory = resolve(process.env.FAHHEM_CACHE_DIR || defaultDirectory, ...(audio ? ['audio'] : []));
  const path = join(directory, `${key}.json`);
  const settings = cloudCacheSettings();
  const cloud = settings && ownerId ? (audio ? cloudAudioCache(settings, ownerId, key) : cloudStudyCache(settings, ownerId, mode, key)) : null;
  const id = cloud?.id || path;
  const label = cloud ? 'CLOUD CACHE' : 'CACHE';
  const readStarted = performance.now();
  const stored = cloud ? await cloud.read(validate, signal) : await readEntry(path, validate, maxBytes);
  console.log(`[PERF] mode=${mode} phase=cache_read backend=${cloud ? 'supabase' : 'local'} duration_ms=${Math.round(performance.now() - readStarted)} hit=${stored !== null}`);
  signal?.throwIfAborted();
  if (stored !== null) {
    console.log(`[${label} HIT] ${mode} ${key.slice(0, 12)}`);
    return { data: stored, cache: 'HIT' };
  }

  let entry = pending.get(id);
  const cache = entry ? 'COALESCED' : 'MISS';
  // Synchronous reservation only for a new generation, not hits or joiners.
  if (!entry) beforeGenerate?.();
  console.log(`[${label} ${cache}] ${mode} ${key.slice(0, 12)}`);

  if (!entry) {
    const controller = new AbortController();
    entry = { controller, waiters: 0, completed: false };
    const current = entry;
    pending.set(id, current);
    current.promise = Promise.resolve().then(async () => {
      controller.signal.throwIfAborted();
      const data = validate(await generate(controller.signal));
      controller.signal.throwIfAborted();
      current.completed = true;
      const writeStarted = performance.now();
      if (cloud) await cloud.write(data);
      else await writeEntry(directory, path, data, maxBytes, maxEntries);
      console.log(`[PERF] mode=${mode} phase=cache_write backend=${cloud ? 'supabase' : 'local'} duration_ms=${Math.round(performance.now() - writeStarted)}`);
      return data;
    }).finally(() => {
      if (pending.get(id) === current) pending.delete(id);
    });
  }

  return { data: await waitFor(entry, id, signal), cache };
}

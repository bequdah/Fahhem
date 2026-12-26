import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
export const accountsRequired = import.meta.env.VITE_REQUIRE_ACCOUNTS === 'true';
const configured = Boolean(url && key);
let client = null;
// A publishable key can be exposed in the browser. Never use a service-role key.
if (configured && !key.startsWith('sb_secret_')) {
  try { client = createClient(url, key); } catch { /* Render a configuration error instead of a blank page. */ }
}
export const supabase = client;
export const accountConfigError = Boolean(url || key || accountsRequired) && !client;

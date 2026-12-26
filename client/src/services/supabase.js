import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
export const accountsRequired = import.meta.env.VITE_REQUIRE_ACCOUNTS === 'true';
const configured = Boolean(url && key);
let client = null;

// Capture the callback status before the SDK consumes the URL.
const callbackUrl = new URL(window.location.href);
const callbackHash = new URLSearchParams(callbackUrl.hash.slice(1));
export const authReturn = {
  code: callbackUrl.searchParams.has('code'),
  error: callbackUrl.searchParams.get('error') || callbackHash.get('error'),
  errorCode: callbackUrl.searchParams.get('error_code') || callbackHash.get('error_code'),
};
// A publishable key can be exposed in the browser. Never use a service-role key.
if (configured && !key.startsWith('sb_secret_')) {
  try { client = createClient(url, key, { auth: { flowType: 'pkce' } }); } catch { /* Render a configuration error instead of a blank page. */ }
}
export const supabase = client;
export const accountConfigError = Boolean(url || key || accountsRequired) && !client;

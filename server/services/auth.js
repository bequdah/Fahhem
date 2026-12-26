// Verify bearer tokens against Supabase Auth. Never trust an account ID supplied by the client.
export function accountSettings(env = process.env) {
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const required = env.REQUIRE_ACCOUNTS === 'true' || env.NODE_ENV === 'production' || Boolean(url || key);
  if (required && (!url || !key || key.startsWith('sb_secret_'))) throw new Error('Supabase account settings are incomplete.');
  const origins = (env.CLIENT_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean);
  if (env.NODE_ENV === 'production' && !origins.length) throw new Error('Set CLIENT_ORIGINS before deploying.');
  if (url) {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('Invalid Supabase URL.');
    if (env.NODE_ENV === 'production' && parsed.protocol !== 'https:') throw new Error('Supabase must use HTTPS in production.');
  }
  return { required, url, key, origins };
}

export function requireAccount(settings, fetchUser = fetch) {
  return async (request, response, next) => {
    if (!settings.required) return next();
    const token = /^Bearer ([^\s]+)$/i.exec(request.get('authorization') || '')?.[1];
    if (!token || token.length > 8192) return response.status(401).json({ error: 'سجّل دخول أولًا.' });
    try {
      const result = await fetchUser(`${settings.url}/auth/v1/user`, {
        headers: { apikey: settings.key, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      if ([400, 401, 403].includes(result.status)) return response.status(401).json({ error: 'جلسة الدخول غير صالحة. سجّل دخول مرة ثانية.' });
      if (!result.ok) return response.status(503).json({ error: 'تعذر التحقق من حسابك. حاول مرة ثانية.' });
      const user = await result.json();
      if (typeof user.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(user.id) || user.role !== 'authenticated' || user.is_anonymous) return response.status(401).json({ error: 'الحساب غير صالح.' });
      request.accountId = user.id;
      next();
    } catch {
      return response.status(503).json({ error: 'تعذر التحقق من حسابك. حاول مرة ثانية.' });
    }
  };
}

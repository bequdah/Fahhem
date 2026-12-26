# Fahhem — accounts and private lecture library

This phase adds Google OAuth sign-in, email/password signup and sign-in, email confirmation, password recovery, a private lecture library, and account authentication for study requests. It does not deploy Fahhem. The local React/Express app can connect to a Supabase project; the original PDF/image is uploaded **only when the student chooses Save lecture**. Reopening downloads the original file and runs the existing PDF.js/OCR pipeline again.

## 1. Create a Supabase project

1. Go to https://supabase.com/dashboard and create a new project named Fahhem. Keep the database password private.
2. Open SQL Editor → New query. Paste the entire contents of `supabase/001_accounts_and_lectures.sql` and run it. This creates the lecture table, private bucket and owner-only row/object policies. Do not run it on an unrelated project.
3. In Authentication → URL Configuration, set Site URL to `http://localhost:5173` during local development and add `http://localhost:5173` to redirect URLs (also add `http://127.0.0.1:5173` if you use that address).
4. Enable the email provider. Keep email confirmation enabled for real users. Supabase's email delivery and limits depend on project configuration; configure production SMTP before public launch.
5. Copy the Project URL and **Publishable key** (legacy anon key also works) from the project's Connect / API Keys settings. Never use a secret key, service_role key, or database password in the frontend or in chat.

Official docs: https://supabase.com/docs/guides/auth ; https://supabase.com/docs/guides/storage/security/access-control ; https://supabase.com/docs/guides/auth/redirect-urls

## 2. Local configuration

In PowerShell, from the repository root:

```powershell
cd "C:\Users\AL Qudah\Desktop\projects\Fahhem"
if (-not (Test-Path client\.env)) { Copy-Item client\.env.example client\.env -ErrorAction Stop }
notepad client\.env
```

Do not overwrite an existing `client/.env`; edit it instead. Fill:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_KEY
VITE_REQUIRE_ACCOUNTS=true
VITE_API_URL=
```

Open **existing** `server/.env` and append the following (keep all existing Gemini settings):

```dotenv
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_PUBLISHABLE_KEY
REQUIRE_ACCOUNTS=true
CLIENT_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Use the same project URL and public key in both. Do not send real credentials to ChatGPT. Both .env files are ignored by Git.

Install the new client dependency using the lockfile and restart both programs:

```powershell
cd "C:\Users\AL Qudah\Desktop\projects\Fahhem\client"
npm ci
npm run dev
```

Second PowerShell:

```powershell
cd "C:\Users\AL Qudah\Desktop\projects\Fahhem\server"
npm start
```

Visit http://localhost:5173. Create an account, confirm your email, and sign in to the original upload-first Fahhem homepage. Use the profile picture (or initial) in the header to open My Lectures or sign out. Upload a PDF, select Save lecture, and return to My Lectures from the reader. The library also has a Back to Fahhem control. Reload, reopen, then test a second account; it must not see the first account's lecture. Delete a test lecture using the confirmation control. No Supabase variables means the legacy guest-mode local workflow remains available; partial configuration fails closed. Set both require flags before a hosted deployment.

## 3. Enable Google sign-in

1. In https://console.cloud.google.com/ create or select a project for Fahhem. Open Google Auth Platform, configure branding (Fahhem and your support email), and choose External if students will use personal Google accounts. While testing, add the Google accounts you intend to test if required by the audience configuration.
2. Configure only the basic identity scopes (`openid`, `email`, `profile`). Create an OAuth client of type **Web application** under Clients.
3. Add `http://localhost:5173` under Authorized JavaScript origins. In Authorized redirect URIs, paste the exact callback URL shown by the Supabase Google provider, normally `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`. This callback is **not** the localhost address.
4. In Supabase Authentication → Sign In / Providers → Google, enable the provider, paste the Google OAuth Client ID and Client Secret, and save. Keep the secret in Supabase only; do not put it in either `.env`, GitHub, or chat.
5. Keep the local Site URL and redirect allowlist configured in step 1 above. Open Fahhem in the local browser and select Continue with Google. New Google users can register automatically. Existing email sign-in stays available; account identity/linking is handled by Supabase, not by a custom email-matching rule.
6. Complete OAuth and newly requested email confirmation/recovery links in the same browser profile that initiated them (PKCE). On localhost, use the computer running Vite rather than a phone.

No new dependencies, SQL migration, server environment variables, or changes to Gemini are needed. Google OAuth requires live configuration and a real sign-in smoke test before public use. The Google G image is the official branding asset from https://developers.google.com/identity/branding-guidelines.

Official setup guide: https://supabase.com/docs/guides/auth/social-login/auth-google

## 4. Deployment later

- Frontend: `VITE_API_URL=https://YOUR_BACKEND_ORIGIN` (no trailing /api), same Supabase public settings, `VITE_REQUIRE_ACCOUNTS=true`.
- Express host: `NODE_ENV=production`, `REQUIRE_ACCOUNTS=true`, same Supabase public settings, `CLIENT_ORIGINS=https://YOUR_FRONTEND_ORIGIN`, and private Gemini key/model variables.
- Update Supabase Site URL and allowed auth redirect URLs to the deployed frontend origin. Update Google OAuth authorized JavaScript origins, review audience/branding and any production verification requirements. Both hosts must use HTTPS.
- No elevated key is required for accounts or lecture storage. Direct Storage and database requests use the signed-in user's access token and RLS. Express checks the same access token using Supabase Auth for each AI request. The optional cloud study cache has its own server-only secret key; see below.

## Current scope / remaining production work

- Account isolation for database rows and private original uploads is enforced by the provided SQL, not just UI filters. Use a dedicated project without broad storage/table policies.
- The optional cloud study cache persists generated explanations, slide questions and generated exams across backend restarts. Old local/guest cache entries are not imported. Exam attempts, chat history and study progress are not stored by the cache.
- Reopening re-renders the original file; slide processing and position are not stored. Library deletion removes the original object, then its metadata; a failed partial upload is shown as incomplete and can be deleted/retried. Cross-service actions are not atomic, and automatic orphan cleanup/account deletion needs a later server-side process.
- Before launch, add per-user and global AI rate limits/spend limits, per-user storage quotas, monitoring, and production abuse controls. A user may still consume their allowed project storage; no public rollout yet.
- Tests use mocked Supabase HTTP and a local PostgreSQL-compatible engine with simplified auth/storage schemas; run the two-real-account smoke test on your own Supabase project before relying on it.


## 5. Enable persistent cloud study cache (optional)

1. Apply the patch to the existing repository. In the root directory on Windows, copy the new migration:
   `Get-Content "supabase\002_cloud_study_cache.sql" -Raw | Set-Clipboard`.
2. Open the existing Fahhem Supabase project → SQL Editor → New query, paste and Run. This adds a new server-only table without changing the lecture table.
3. Push the new commit to GitHub and allow Render to deploy. The local cache remains the default until explicitly enabled.
4. In Supabase → Project Settings → API Keys, create/copy a **secret** key starting with `sb_secret_`. Do not use a publishable key for this setting. This is a privileged key; never put it in the client, Vercel, chat, screenshots, or Git. Keep the existing publishable key for auth.
5. In Render → fahhem-api → Environment, add `FAHHEM_CACHE_BACKEND=supabase` and `SUPABASE_CACHE_SECRET_KEY=<secret key>`. Save both together and wait for the redeploy. Leave existing settings unchanged. To use cloud caching locally, set the same variables in server/.env only; otherwise local development uses its disk cache.
6. Health endpoint `/api/health` should report `cacheBackend: supabase`; this indicates configuration only. Generate a new explanation as a signed-in user, confirm `[CLOUD CACHE SAVED]` in Render logs, then repeat with the identical rendered slide and context and look for `[CLOUD CACHE HIT]`. After a restart, repeat and check for HIT. Repeat with a different account and confirm it misses instead of returning the first account's result.

The server scopes the cache by verified Supabase user ID, hashes the rendered images and context, includes generation instructions/schema and exam settings in the existing key, and revalidates stored results. Direct access by anon/authenticated clients is revoked. No lecture images or OCR text are additionally uploaded to the cache table. Original generated content can contain private lecture material, so the result table must remain server-only. Rows are removed on account deletion; there is no automatic expiry or migration of existing Render disk cache. The cache is not a per-lecture study history, so deleting a saved lecture alone does not delete its content-keyed results. Different image rendering across devices, changed candidate context or changed prompt/schema can cause a miss. A database error is a cache miss; valid generated answers can still be returned even if writing fails. Cloud cache operation is tested against a mocked Data API; apply the migration and perform the real smoke test in your project before relying on persistence.

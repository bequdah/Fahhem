# Owner-only Engineering Explorer and API documentation

The Engineering Explorer is a separate, lazy-loaded owner workspace in the Fahhem account menu. It illustrates authenticated request flows, cache HIT/MISS, Gemini generation, English TTS, Supabase direct-to-browser operations, and process health. Simulation controls do not call AI or modify student data. OpenAPI JSON documents all Express API endpoints and can be downloaded by the configured owner for the GP2 report and assessment. Supabase-managed library, authentication and Mistake Bank operations are shown as direct service flows, not invented Express endpoints.

## Enable the owner

1. Open Supabase Authentication > Users. Locate your actual account and copy its **User UID** (the immutable UUID, not your email address or a key).
2. Render > fahhem-api > Environment: add `FAHHEM_ADMIN_USER_ID` with that exact UID. Keep all other settings unchanged. Redeploy the API if required.
3. Apply the same server-only environment variable in the existing local `.env.docker` file (do not overwrite the file), then rebuild:
   `docker compose --env-file .env.docker up -d --build --wait --wait-timeout 90`
4. After the frontend deploys, sign in with the owner account. Open the account menu; the option appears after verification by the backend.
5. Confirm the same menu on a different account does not show the option. Unsigned requests return 401; another successfully authenticated account returns 403 at both `GET /api/admin/access` and `GET /api/admin/explorer`.

Do not add the UUID to a Vite variable, commit real IDs or API credentials, or change Supabase role metadata. If the setting is absent or malformed, owner access is disabled. The existing bearer verification obtains the authenticated UUID from Supabase; request-supplied IDs and email addresses cannot grant access. Every documentation fetch rechecks authorization; the server marks successful and rejected owner-router responses private/no-store. The React app resets with account changes. The downloadable document contains API contracts, not live logs, student data, credentials or provider prompts. It can be shared separately for academic assessment if appropriate. This feature does not grant database/service-role privileges or enable live admin actions.

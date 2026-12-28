# Docker — reproducible local deployment

Fahhem has two containers. The frontend uses Vite's production bundle in unprivileged Nginx; the backend runs Express as the non-root Node user. Both use the existing source and npm lockfiles. The containers communicate on the private Compose network; only Nginx's port is published, on the local machine. Docker does **not** run a new database or a model locally. Supabase and Gemini remain external HTTPS services; the full authenticated demonstration still needs valid provider configuration and Internet access.

```mermaid
flowchart LR
  B[Browser: localhost:8080] -->|HTML / JS / API| F[Nginx frontend container]
  F -->|/api/* on private Docker network| A[Express backend container]
  A -->|HTTPS| G[Gemini API]
  A -->|HTTPS token verification and optional cloud cache| S[Supabase Auth / PostgreSQL / Storage]
  B -->|HTTPS auth and private library / mistakes| S
  A --> V[(Local cache named volume)]
```

This is a separate local/final-demonstration deployment option, not a migration of the existing Vercel/Render site. The images are built locally and in GitHub Actions; no Docker Hub account or registry push is required for these instructions.

## Prerequisites

- Docker Desktop with Linux containers and Docker Compose v2 (Windows/macOS), or Docker Engine + Compose v2 (Linux).
- A checked-out copy of the repository.
- Internet access to download base images and npm dependencies on the first build.
- A free local port 8080, or choose a different port in the Docker environment file.

From PowerShell in the repository root, check:

```powershell
docker version
docker compose version
```

## 1. Key-free local preview

Without an existing root .env or overriding shell environment variables, the default configuration starts a local development-mode API and displays the frontend without login. Do not expose this unauthenticated configuration publicly. Health and UI can be checked without a provider key; AI generation cannot work without one, and cloud/account-only features need actual accounts.

```powershell
docker compose up -d --build --wait --wait-timeout 90
docker compose ps
docker compose images
Invoke-RestMethod http://localhost:8080/api/health
```

Open http://localhost:8080. The health check should return `status: ok`, `service: fahhem-api` and `cacheBackend: local`. Health is process readiness (not proof of Gemini/Supabase availability).

```powershell
docker compose down
```

## 2. Full authenticated demonstration

Use the existing Supabase project (with migrations 001–004 already applied) and available Gemini models. From the repository root, create a local environment file only if it does not already exist:

```powershell
if (!(Test-Path .env.docker)) { Copy-Item .env.docker.example .env.docker }
notepad .env.docker
```

Set the following values in that file. All values are local; never submit or commit the file.

| Setting | Value |
| --- | --- |
| FAHHEM_DOCKER_NODE_ENV | production |
| REQUIRE_ACCOUNTS | true |
| SUPABASE_URL | Existing project HTTPS URL |
| SUPABASE_PUBLISHABLE_KEY | Existing publishable (or legacy anon) key, never service_role |
| GEMINI_API_KEY | Existing server-only Gemini key |
| GEMINI_*_MODEL / GEMINI_TTS_VOICE | Match working Render settings |
| FAHHEM_CACHE_BACKEND | supabase for cloud cache, or local for a separate Docker disk cache |
| SUPABASE_CACHE_SECRET_KEY | Existing server-only sb_secret_ key if cloud cache is selected; otherwise blank |
| FAHHEM_HTTP_PORT | 8080 (or another free host port) |

In Supabase Authentication > URL Configuration, allow `http://localhost:8080` as an additional redirect URL (use the chosen port). Keep the production Site URL and existing redirects unchanged. Always open the local demo using the allowlisted origin. Supabase's existing Google provider redirect callback stays the same.

```powershell
docker compose --env-file .env.docker up -d --build --wait --wait-timeout 90
docker compose --env-file .env.docker ps
docker compose --env-file .env.docker images
Invoke-RestMethod http://localhost:8080/api/health
```

Open http://localhost:8080, sign in, open or upload a test lecture, request an explanation, open Listen, take a quiz and confirm that a wrong answer reaches Mistake Bank. Repeat the explanation and inspect the backend log for a cache hit. These are live acceptance checks; they are not performed by the synthetic CI smoke test. The authenticated local demo shares the configured Supabase project's account data, so use a test account and non-sensitive lecture.

```powershell
docker compose --env-file .env.docker logs --tail 100 backend
docker compose --env-file .env.docker down
```

Vite public variables are compiled into the frontend image, so rebuild when the public key, project URL or account requirement changes. Server keys are injected only into the API container at runtime, not included in either build context or passed as Docker build arguments. Do not share `docker inspect` or resolved Compose output: those can show runtime environment values. Use `docker compose --env-file .env.docker config --quiet` to validate without printing them.

Local cache is kept in the Compose named volume across container recreation. Normal `down` preserves it; `down -v` deletes the local cache volume, not Supabase data. Don't reuse an unauthenticated development deployment as a public service.

## 3. Automated Docker verification and GP2 evidence

The existing Fahhem CI workflow now includes **Docker build and smoke test**. On a GitHub-hosted runner it builds both images with locked npm dependencies, starts the stack, waits for health, verifies the production HTML, a JavaScript asset and the PDF.js module worker’s JavaScript Content-Type, reaches the Express health endpoint through Nginx, verifies unauthenticated requests return 401, checks that both processes run as non-root and that a cache file survives container recreation. Synthetic account settings avoid calls to Gemini or Supabase. The CI job cleans up its ephemeral containers and volume. Quality gate requires Docker as well as the existing frontend and backend jobs to succeed. The check name used by Vercel remains unchanged.

After pushing, verify the Docker job and Quality gate are green. Download the artifact **docker-build-and-smoke-evidence** containing build, smoke, and container logs/status. For GP2, also capture local `docker compose ps`, `docker compose images`, and the running authenticated application; record the tested SHA. A successful CI run does not prove real provider functionality. The first Docker build/run must be verified on a Docker-capable machine or hosted CI runner.

Base images use Node 24 and Nginx stable Alpine tags (security updates can change their digest); npm installation is locked through the committed lockfiles. This provides repeatable build instructions, not a guarantee of bit-for-bit identical images forever.

## Troubleshooting

- Docker daemon unavailable: open Docker Desktop, switch to Linux containers and retry.
- Port already allocated: change `FAHHEM_HTTP_PORT` in the Docker env file and update the Supabase allowed local redirect URL accordingly.
- Backend unhealthy: inspect only the backend logs; check matching Supabase public credentials, required account configuration, and local/cloud cache selection.
- Login returns to the hosted site: check the exact local redirect URL in Supabase.
- AI or voice fails while health is green: verify the existing Gemini key, model availability, quota and Internet access. Do not put the Gemini key in Vite.
- PDF worker fails to load: rebuild the frontend image after updating Nginx, hard-refresh the browser, and confirm the PDF worker’s .mjs request has a JavaScript Content-Type.
- Image build fails: confirm registry/npm access and Docker disk space.

References: [Docker Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/), [Compose up](https://docs.docker.com/reference/cli/docker/compose/up/), [named volumes](https://docs.docker.com/engine/storage/volumes/), [unprivileged Nginx](https://github.com/nginx/docker-nginx-unprivileged).

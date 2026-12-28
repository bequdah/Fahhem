# Continuous Integration and Delivery

## GitHub Actions

The workflow is `.github/workflows/main.yml` (Fahhem CI). It runs on pushes, pull requests and manual dispatch, using GitHub-hosted Ubuntu runners and Node.js 24. Backend and frontend jobs run independently with `npm ci` and their own lockfile-based npm caches. The backend runs the existing logic, authentication and cache tests plus a real-process HTTP smoke test. The new smoke test starts Express on an OS-assigned port using synthetic production account settings, checks the health response and an unauthorized request, and does not call Gemini or Supabase. The frontend runs all client test files and builds the Vite production bundle, then confirms that the output exists. Its CI-only bundle is not deployed: Vercel builds with the project's own environment configuration.

The stable **Quality gate** check succeeds only if all three required jobs succeed (backend, frontend and Docker). Each job saves test/build logs as a downloadable GitHub Actions artifact for 30 days; the gate summarizes the tested commit and job outcomes. GitHub also retains its normal run log. No production API keys, database credentials, deployment tokens or secrets are needed for CI. The workflow only receives read access to repository content and does not persist checkout credentials. Do not switch it to `pull_request_target` for untrusted PR code.

### Reproduce checks locally

From the repository root, with Node.js 24 installed:

```powershell
cd server
npm ci
npm test
cd ../client
npm ci
npm test
npm run build
```

The CI tests use synthetic inputs and mocks; they do not prove actual Gemini availability, live Supabase RLS, UI behavior or production deployment. Run live acceptance, security and performance checks separately.

## Continuous delivery using existing hosting integrations

The current site is hosted on Vercel (client) and Render (API). Keep the existing production environment variables and the linked repository/production branch. Do not expose secrets in GitHub or the build logs. Deployment integration is performed by the providers rather than a separate GitHub Actions deploy-token step:

1. Apply the CI patch and push to the connected GitHub branch (normally main).
2. Open GitHub Actions > Fahhem CI and confirm Backend tests, Frontend tests and build, Docker build and smoke test, and Quality gate are green for that commit. Download the evidence artifacts if needed for project assessment.
3. In Render > fahhem-api > Settings, set Auto-Deploy to **After CI Checks Pass** if the service is linked to GitHub. Render waits for CI checks on the commit before deploying. Verify against the next planned commit, and confirm the matching SHA in Deploys.
4. In Vercel > fahhem > Settings > Deployment Checks, if available for the account/project, require the GitHub **Quality gate** check. Ensure the project is connected to GitHub and automatic production aliasing is enabled. Vercel can build a deployment before checks pass, but holds promotion until the required check succeeds. If the feature is not available or the project is not connected, manually deploy/promote only a verified commit until a supported gated deployment is configured.
5. Verify the frontend and API deployments match the tested commit and record deployment evidence. Do not claim the CD gate is active prior to configuring and verifying the provider settings.

The workflow itself neither deploys nor changes hosting configuration. No extra paid services or deploy hooks are required for the native integrations if supported by the current hosting account. Deployment status and live acceptance must be checked in the providers; green CI alone is not a deployment success.

Official references:
- GitHub Actions Node.js: https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs
- Render CI integration: https://render.com/docs/deploys#integrating-with-ci
- Vercel Deployment Checks: https://vercel.com/docs/deployment-checks#github-checks

The Docker job builds and runs both containers, verifies the same-origin proxy and protected API, tests local volume persistence and archives evidence. See [Docker guide](docker.md). The existing production deployment remains on Render/Vercel.

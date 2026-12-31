# Fahhem | فَهِّم

An AI-assisted university study platform that helps students understand lecture slides in Jordanian Arabic while preserving English academic terminology.

[Live platform](https://fahhem.vercel.app/) · [Project documentation](docs/project-overview.md)

[![Fahhem CI](https://github.com/bequdah/Fahhem/actions/workflows/main.yml/badge.svg)](https://github.com/bequdah/Fahhem/actions/workflows/main.yml)

## Contents

- [Overview](#overview)
- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Docker](#docker)
- [API](#api)
- [AI processing and caching](#ai-processing-and-caching)
- [Testing and CI/CD](#testing-and-cicd)
- [Deployment](#deployment)
- [Limitations and future work](#limitations-and-future-work)
- [AI-assisted development](#ai-assisted-development)
- [Academic information](#academic-information)
- [Documentation](#documentation)

## Overview

University students often switch between lecture slides, external explanations and practice resources. Fahhem brings these activities together in one study environment, with the student's own lecture materials as the primary source of information. Its objectives are to make academic content easier to understand, provide opportunities for self-assessment and help students revisit their mistakes. All current student features are available free of charge.

## Features

| Feature | Purpose |
| --- | --- |
| Lecture viewer | View PDF lectures and supported images. |
| Explain Slide | Receive slide explanations in Jordanian Arabic with English terminology. |
| Adaptive slide context | Use neighboring slides when the selected slide lacks sufficient context. |
| Mathematical notation | Render mathematical expressions using KaTeX. |
| Ask Faheem | Ask contextual follow-up questions about lecture content. |
| Review questions | Practice and receive feedback on individual slides. |
| Exam Mode | Generate customized practice examinations. |
| Audio explanations | Listen to generated explanations. |
| Student accounts | Sign in and manage a personal lecture library. |
| Mistake Bank | Revisit previous mistakes for revision. |
| Study cache | Reuse previously generated content through local or cloud caching. |

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite |
| Backend | Node.js, HTTP API |
| AI services | Google Gemini |
| Authentication and database | Supabase |
| Mathematical rendering | KaTeX |
| Containerization | Docker, Docker Compose |
| Version control and CI | GitHub, GitHub Actions |
| Hosting | Vercel (frontend), Render (API) |

## Architecture

The browser displays lecture materials and prepares slide images and extracted text. The backend handles study requests, context selection, caching and communication with Gemini. Supabase supports student accounts and persistent data. The frontend and API are deployed separately.

See [Architecture](docs/architecture.md) and [Design decisions](docs/decisions.md) for further details.

## Getting started

### Prerequisites

- Node.js 22.13+ (Node.js 24 LTS recommended) and npm.
- A Gemini API key for AI-powered features.
- Supabase configuration for account-based features; consult the environment examples and setup documentation.
- Docker Desktop / Docker Compose v2 for containerized operation.

### Backend

From the repository root, open PowerShell:

```powershell
cd server
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Configure your Gemini API key and `GEMINI_MODEL` in `server/.env`. Preserve existing working settings. Never commit credentials or local environment files.

Optional per-feature model settings:

```dotenv
GEMINI_EXPLAIN_MODEL=gemini-3.5-flash
GEMINI_QUESTIONS_MODEL=gemini-3.1-flash-lite
GEMINI_ASK_MODEL=gemini-3.5-flash-lite
```

These are previously used examples, not guaranteed available models. Test availability with your own account. Missing or empty per-feature settings use `GEMINI_MODEL`; this configuration alone does not provide automatic fallback after an error. The selected model is shown in server logs. Changing only the model does not invalidate existing valid explanation or question cache entries.

```powershell
npm start
```

### Frontend

Open a second PowerShell window from the repository root:

```powershell
cd client
npm ci
npm run dev
```

- Frontend: http://localhost:5173
- API health: http://localhost:3000/api/health

Consult the `.env.example` files for account, cache and API configuration. Keep development credentials and data separate from production.

## Docker

From the repository root:

```powershell
docker compose up -d --build --wait --wait-timeout 90
docker compose ps
```

Open http://localhost:8080. The default local configuration without credentials supports frontend and API checks only. For authentication, AI features and full student functionality, follow the [Docker guide](docs/docker.md) to configure `.env.docker`, Supabase and Gemini.

Stop the containers with:

```powershell
docker compose down
```

Local Docker configuration does not require changing the existing Vercel or Render deployment settings.

## API

The following core study endpoints are documented here; this is not an exhaustive route inventory.

| Method | Endpoint | Response fields |
| --- | --- | --- |
| GET | `/api/health` | Service health |
| POST | `/api/explain` | `explanation` |
| POST | `/api/questions` | `questions` |
| POST | `/api/ask` | `answer`, `contextOffsets` |

Study requests accept `{ image, text }`. The image is required as a base64 data URL (JPEG, PNG or WebP); text is optional. Explanation requests may also include `context: [{ offset, image, text }]` for up to four neighboring slides with offsets -2, -1, +1 and +2. Contextual responses may include `contextOffsets` to identify supporting slides. The backend validates generated JSON before returning it to the frontend.

PDF text extraction runs locally in the browser. OCR may require an internet connection to download language and engine assets; if extraction fails, image-based analysis can continue. Question generation sends the selected slide image and supporting text to Gemini, rather than the entire lecture.

### Engineering Explorer

An optional private owner workspace provides illustrative request-flow demonstrations and an OpenAPI 3.0 JSON download. Configure the server-side `FAHHEM_ADMIN_USER_ID` with the verified Supabase account UUID. See the [Engineering Explorer guide](docs/engineering-explorer.md). Its simulations do not invoke Gemini.

## AI processing and caching

### Adaptive slide context

- The browser prepares the target slide and compressed images of up to four available neighboring slides.
- On a cache miss, Gemini initially receives the target and its immediate neighbors. If essential context is missing, it can return `needsMoreContext`.
- Only when needed, the backend repeats the request with the second context ring (up to two slides on either side). Contextual processing is limited to two Gemini requests, with an overall server budget of 90 seconds and 55 seconds per request.
- Neighboring slides provide supporting evidence rather than independent explanations. Missing information should be acknowledged instead of guessed. Supporting slide references are displayed where applicable.
- Single-image explanations and review questions retain their separate processing paths. This mechanism does not currently use embeddings or a vector database.
- When usage data is available, `[gemini]` logs report duration and input/output/total tokens. `[CONTEXT EXPAND]` indicates expansion. Original images and text are not recorded in these logs.

### Ask Faheem

After a successful explanation, students can submit follow-up questions of up to 1,000 characters. Requests include the target image, candidate context, previous explanation and the last six question-answer pairs. Slide images are treated as the source of evidence; conversation history is supporting context, not authoritative evidence.

Faheem starts with the immediate context and previously used neighbors and can expand once if necessary. Answers use Jordanian Arabic, mathematical notation and slide references where applicable. The feature is designed to stay within the lecture material.

Closing the explanation cancels the current request and clears temporary conversation history. Personal follow-up questions and answers are not stored in the server study cache. Each new question requires an independent generation request (up to two when context expands), without changing the original explanation or review questions.

### Mathematical notation

Gemini returns mathematical notation in existing JSON text fields. The client loads KaTeX when required and renders formulas left-to-right within Arabic text. The rendering mechanism also handles supported mathematical syntax that is not explicitly delimited. Unsupported expressions fall back to text. Ambiguous symbols should not be guessed. Changes to generation instructions invalidate the corresponding older cached answers.

### Study cache

The platform supports local and cloud caching. The following details describe the local disk cache; consult the environment examples for account-based and cloud configuration.

A successful explanation or question request saves JSON in `server/cache/`. Repeating the same request for the same slide and context can reuse that result without contacting Gemini, including after a server restart.

- `[CACHE MISS]`: a new generation request is needed.
- `[CACHE HIT]`: a stored result is returned.
- `[CACHE COALESCED]`: concurrent identical requests share one generation operation.
- Explanation and question caches are independent. Failed requests, original slide images, extracted source text and API keys are not stored in the local cache.
- Cache identity uses SHA-256 of the submitted slide image, request type, generation instruction version and response schema. Contextual explanations also include ordered candidate context images and offsets, even if the second ring is not sent to Gemini.
- Changing the image, context or generation instructions can create a new cache identity; changing only the model does not invalidate valid entries.
- The local cache retains the latest 500 results by save time without a time-based expiry. Different image compression or rendering may produce different identities.
- The local cache is excluded from Git and is not intended as a shared public multi-user store. To clear it, stop the backend and remove `server/cache/`.
- Results generated before caching was introduced are not automatically available in the cache.

## Testing and CI/CD

Run backend checks from `server/`:

```powershell
npm test
```

Run frontend checks from `client/`:

```powershell
npm test
npm run build
```

Backend automated tests do not require a real Gemini key or connection. To check actual Gemini availability using your local configuration, run from `server/`:

```powershell
node test-gemini.js
node test-gemini.js explain
node test-gemini.js questions
node test-gemini.js ask
```

Manual verification should cover uploading PDF or PNG/JPG materials, requesting explanations and questions, closing an explanation during loading, navigating to another slide, testing mathematical rendering, completing practice exams, reviewing mistakes and checking account isolation.

The [Fahhem CI workflow](.github/workflows/main.yml) runs on pushes, pull requests and manual dispatch. It executes backend and frontend tests and builds using Node.js 24. The Quality Gate combines test, build and Docker smoke-check results. Test and build logs are available as workflow artifacts. See [CI/CD documentation](docs/ci-cd.md) for details.

## Deployment

- Frontend: [Vercel](https://fahhem.vercel.app/)
- Backend: [Render API](https://fahhem-api.onrender.com/)
- Accounts and persistent data: Supabase

Keep development and production configuration separate. For academic assessment, use the fixed commit or release identified in the submitted report rather than assuming the live deployment is identical to that snapshot.

## Limitations and future work

### Current limitations

Fahhem relies on external AI services. During testing, some requests required a retry or experienced temporary delays, particularly audio generation. External service demand and usage limits may contribute to these interruptions. Caching and retry options help reduce their impact, but service availability remains outside the platform's direct control.

AI-generated content can contain inaccuracies. Practice examinations are intended for self-assessment, not as official university assessments. Internet access is required for online features. Testing covered text-based slides, images, C++ examples and discrete mathematics; accuracy across more complex mathematical material and handwritten notes has not been comprehensively evaluated.

### Future work

- Analyze past examinations provided by instructors to generate new practice questions reflecting their assessment style and current lecture content.
- Recommend personalized revision material based on recurring mistakes.
- Improve reliability and capacity through higher service limits while preserving free student access where possible.
- Support additional document formats and handwritten notes.
- Connect relevant information across multiple lectures.
- Evaluate learning outcomes with students from different academic disciplines.

These are proposed improvements, not claims of currently implemented functionality.

## AI-assisted development

Fahhem is an individual graduation project. As the sole student developer, I needed support across planning, implementation, troubleshooting and documentation. ChatGPT accompanied me throughout the project journey, while OpenAI Codex assisted with code generation, implementation and debugging.

I directed the project, evaluated proposed solutions, provided feedback, tested implemented features and made final decisions. AI-assisted changes were evaluated through manual testing and automated checks where applicable. Google Gemini serves a separate role as the AI service used within Fahhem to generate educational content.

## Academic information

| Field | Details |
| --- | --- |
| Project | Fahhem |
| Developer | Mohammad Amjad Qudah |
| Programme | Artificial Intelligence |
| University | Jordan University of Science and Technology (JUST) |
| Course | Graduation Project II (Application Track) |
| Academic year | 2026/2027 |

## Documentation

- [Project overview](docs/project-overview.md)
- [Requirements](docs/requirements.md)
- [Architecture](docs/architecture.md)
- [Implementation plan](docs/implementation-plan.md)
- [Design decisions](docs/decisions.md)
- [Progress](docs/progress.md)
- [Docker guide](docs/docker.md)
- [CI/CD guide](docs/ci-cd.md)
- [Engineering Explorer](docs/engineering-explorer.md)

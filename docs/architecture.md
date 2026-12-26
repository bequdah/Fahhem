# Architecture

```text
Fahhem/
├── client/
│   ├── src/App.jsx              # Upload, vertical viewer, study modal
│   ├── src/styles.css           # Fahhem visual identity
│   ├── src/services/ocrService.js
│   └── vite.config.js           # React and development API proxy
├── server/
│   ├── server.js                # Express, health, request limits
│   ├── routes/study.js          # /api/explain, /api/questions, /api/ask
│   ├── services/aiService.js    # Gemini, prompts, schemas, validation
│   ├── services/studyCache.js   # Persistent, local SHA-256 study result cache
│   ├── cache/                   # Generated JSON results (ignored by Git)
│   ├── tests/aiService.test.js
│   └── test-gemini.js           # Optional live provider check
└── docs/
```

## Data flow

1. Browser reads the PDF or image. PDF.js renders pages and extracts text; OCR is a fallback. Pages remain in browser memory.
2. Selecting فهمني opens the study action menu. The selected slide image (compressed JPEG) and optional extracted text go to the backend. For explanations, the browser also sends up to four lower-resolution neighboring slides from the current lecture, identified by relative offsets.
3. Express checks request size. The shared study service checks the image payload and derives a SHA-256 key from the image bytes, operation, exact prompt/schema and, for contextual explanations, the sorted candidate context image digests and offsets. A valid cached result is returned immediately; a miss calls Gemini using the server-side key. Concurrent misses for the same key share one generation.
4. On a miss, Gemini receives the target image and extracted text, plus existing immediate neighbors for explanations. If Gemini explicitly signals a missing dependency and outer neighbors exist, the server sends a single expanded request with those additional images. The context decision is not cached; only a validated final explanation is written atomically. The service validates citations against the supplied offsets and rejects invalid or interrupted output. No further expansion is permitted. Standalone images and questions use the previous path.
5. React displays the explanation or interactive questions, converting relative source offsets into slide-number references. Closing the modal aborts the request and rejects stale results; the server also attempts to abort the upstream request on disconnect.

## Follow-up questions

After a slide explanation has loaded, the modal exposes a persistent composer. The browser reuses the current slide and context payload, sends the latest question with the prior explanation and at most six successful conversation turns, and renders the answer using the same math-aware text component. The server validates the question, history and context and explicitly treats previous answers as untrusted conversation context. It starts with immediate neighbors and any previously cited outer neighbors; at most one expansion is permitted. Questions and answers are not written to the shared study cache. Closing the modal aborts the request and discards its in-memory thread.

## Scope and limitations

Local-development MVP: no authentication, user accounts, saved lectures, billing control or production rate limiting. The local study cache stores generated results only, is limited to the newest 500 entries, and is not a public multi-user cache. OCR may require external language/core downloads; images remain usable if text extraction fails. Test the live Gemini model and actual lecture accuracy before considering deployment. No Firebase, Docker, CI/CD, or database until a later agreed phase.

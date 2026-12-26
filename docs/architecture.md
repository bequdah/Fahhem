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
│   ├── routes/study.js          # /api/explain and /api/questions
│   ├── services/aiService.js    # Gemini, prompts, schemas, validation
│   ├── services/studyCache.js   # Persistent, local SHA-256 study result cache
│   ├── cache/                   # Generated JSON results (ignored by Git)
│   ├── tests/aiService.test.js
│   └── test-gemini.js           # Optional live provider check
└── docs/
```

## Data flow

1. Browser reads the PDF or image. PDF.js renders pages and extracts text; OCR is a fallback. Pages remain in browser memory.
2. Selecting فهمني opens the study action menu. Only the selected slide image (compressed JPEG) and optional extracted text go to the backend.
3. Express checks request size. The shared study service checks the image payload and derives a SHA-256 key from the image bytes, operation and exact prompt/schema. A valid cached result is returned immediately; a miss calls Gemini using the server-side key. Concurrent misses for the same key share one generation.
4. On a miss, Gemini receives the slide image and text context. The service requests structured JSON, validates the result and saves it atomically to a local JSON file. Invalid or interrupted output returns a controlled error and is not saved.
5. React displays the explanation or interactive questions. Closing the modal aborts the request and rejects stale results; the server also attempts to abort the upstream request on disconnect.

## Scope and limitations

Local-development MVP: no authentication, user accounts, saved lectures, billing control or production rate limiting. The local study cache stores generated results only, is limited to the newest 500 entries, and is not a public multi-user cache. OCR may require external language/core downloads; images remain usable if text extraction fails. Test the live Gemini model and actual lecture accuracy before considering deployment. No Firebase, Docker, CI/CD, or database until a later agreed phase.

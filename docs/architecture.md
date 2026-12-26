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
│   ├── tests/aiService.test.js
│   └── test-gemini.js           # Optional live provider check
└── docs/
```

## Data flow

1. Browser reads the PDF or image. PDF.js renders pages and extracts text; OCR is a fallback. Pages remain in browser memory.
2. Selecting فهمني opens the study action menu. Only the selected slide image (compressed JPEG) and optional extracted text go to the backend.
3. Express checks request size. The shared study service checks the image payload and calls Gemini using the server-side key.
4. Gemini receives the slide image and text context. The service requests structured JSON and validates the result. Invalid or interrupted output returns a controlled error.
5. React displays the explanation or interactive questions. Closing the modal aborts the request and rejects stale results; the server also attempts to abort the upstream request on disconnect.

## Scope and limitations

Local-development MVP: no authentication, persistence, cache, billing control or production rate limiting. OCR may require external language/core downloads; images remain usable if text extraction fails. Test the live Gemini model and actual lecture accuracy before considering deployment. No Firebase, Docker, CI/CD, or database until a later agreed phase.

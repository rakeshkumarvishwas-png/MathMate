# MathMate V14 Pro Candidate — Mobile + Desktop Foundation

This is a separate candidate based on the supplied MathMate v13 Pro source. The original v13 archive is not modified.

## Current candidate changes
- Mobile viewport zoom is enabled for accessibility.
- Mobile layout receives touch-target, safe-area, overflow, and reduced-motion refinements.
- Gemini API key is no longer persisted in localStorage by the application.
- Gemini API requests send the key in the `x-goog-api-key` request header instead of the URL query string.
- Existing persisted `mathmate_gemini_key` is removed on startup in this candidate.
- PWA manifest is updated for the V14 candidate.
- Service-worker cache name is isolated to this candidate; activation only removes caches whose names begin with `mathmate-`, rather than deleting every origin cache.
- Existing math tools, OCR, PDF, history, and practice features are retained as inherited functionality; they have not yet all been runtime-validated.

## Run on Windows
1. Install Python 3 if it is not already installed.
2. Double-click `Start-MathMate-Windows.bat`.
3. Open `http://localhost:8766/` in Chrome or Edge.

## Run on macOS / Linux
Run `./Start-MathMate-Mac-Linux.sh`, then open `http://localhost:8766/`.

## Mobile testing
For installation as a PWA and camera access from another phone, deploy this folder to an HTTPS host (for example GitHub Pages). `localhost` works for local desktop testing, but a phone accessing a computer's LAN IP is not treated as a secure context by all browsers. Camera and PWA installation require HTTPS or localhost.

## Security note
The Gemini key is kept in page memory for the current tab and is not saved by this app to browser storage. A browser-side key is still visible to the user and can be exposed by a compromised page or browser extension. A production public deployment should use a protected backend proxy with rate limiting and secret management; that backend is not included in this candidate yet.

## Validation performed
- JavaScript syntax check (`node --check app.js`)
- Service-worker syntax check (`node --check sw.js`)
- Manifest JSON parse
- Static DOM-ID reference scan (remaining dynamic IDs are generated at runtime)
- Static security scan for Gemini URL query-key usage and localStorage key persistence

Full device, browser, OCR accuracy, mathematical correctness, and live Gemini API tests remain pending.

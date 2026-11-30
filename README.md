# MathMate V16 MathTool — Candidate Build

This is a separate candidate based on the supplied MathMate v13 Pro source. The original v13 archive is not modified.

## Current candidate changes
- Mobile viewport zoom is enabled for accessibility.
- Mobile layout receives touch-target, safe-area, overflow, and reduced-motion refinements.
- Gemini API key is no longer persisted in localStorage by the application.
- Gemini API requests send the key in the `x-goog-api-key` request header instead of the URL query string.
- Existing persisted `mathmate_gemini_key` is removed on startup in this candidate.
- PWA metadata now consistently identifies this package as V16 MathTool.
- Service-worker cache name is isolated to this candidate; activation only removes older caches beginning with `mathmate-v16-mathtool-`. It does not delete caches belonging to the protected v13 or other MathMate versions.
- Existing math tools, OCR, PDF, history, and practice features are retained as inherited functionality; they have not yet all been runtime-validated.

## Run on Windows
1. Install Python 3 if it is not already installed.
2. Double-click `Start-MathMate-Windows.bat`.
3. Open `http://localhost:8766/` in Chrome or Edge. The development server binds only to `127.0.0.1` (this computer), not the local network.

## Run on macOS / Linux
Run `./Start-MathMate-Mac-Linux.sh`, then open `http://localhost:8766/`. The development server binds only to `127.0.0.1`.

## Mobile testing
For installation as a PWA and camera access from another phone, deploy this folder to an HTTPS host (for example GitHub Pages). `localhost` works for local desktop testing, but a phone accessing a computer's LAN IP is not treated as a secure context by all browsers. Camera and PWA installation require HTTPS or localhost.

## Security note
The Gemini key is kept in page memory for the current tab and is not saved by this app to browser storage. A browser-side key is still visible to the user and can be exposed by a compromised page or browser extension. A production public deployment should use a protected backend proxy with rate limiting and secret management; that backend is not included in this candidate yet.

## Known limitations (not yet resolved)
- Tailwind CSS, Tesseract.js, PDF.js, and web fonts are loaded from CDNs. The app shell can be available offline after a successful online visit, but a first-time offline install and guaranteed offline OCR/PDF operation are not supported yet.
- OCR language data may need a network download on first use; Hindi OCR accuracy must be measured with representative Hindi worksheets and exam PDFs.
- Gemini calls are made from the browser. The API key is not persisted by this app, but a public production deployment should use a protected backend proxy with rate limiting and secret management.
- No claim is made that all class 1–12 NCERT/RBSE/CBSE curricula or all competitive-exam syllabi are complete; curriculum coverage needs a separate content audit.

## Validation performed
- JavaScript syntax check (`node --check app.js`)
- Service-worker syntax check (`node --check sw.js`)
- Manifest JSON parse
- Static DOM-ID reference scan (remaining dynamic IDs are generated at runtime)
- Static security scan for Gemini URL query-key usage and localStorage key persistence

Full device, browser, OCR accuracy, mathematical correctness, and live Gemini API tests remain pending.

### V16 candidate pass (2026-12-01)
- Candidate package metadata, Windows/macOS/Linux launcher titles, CSS candidate comment, and security comment aligned to V16 MathTool.
- Service-worker cache namespace bumped to `mathmate-v16-mathtool-cache-v2` so updated caching rules are installed as a fresh worker cache.
- Same-origin app files use cache-first behavior; allowlisted CDN files use network-first behavior with an 8-second request timeout and last-known cached fallback.
- `node --check app.js`: passed.
- `node --check sw.js`: passed.
- `manifest.json` parse and V16 identity assertion: passed.
- Static DOM scan: 200 literal HTML IDs and 175 static `getElementById` references. The only unresolved strings are `alg-`, `geo_`, `tab-`, `tpl-` (runtime-generated ID prefixes) and `quizSeeStepsBtn` (created dynamically in the quiz feedback UI).
- Headless browser smoke test did not complete in the build environment; no claim of full interactive runtime validation is made.

### V16 candidate hardening pass (2026-12-01)
- Fixed cache cleanup scope: the V16 service worker now removes only older V16 MathTool caches and leaves v13/other MathMate caches untouched.
- Bumped the V16 cache version to `mathmate-v16-mathtool-cache-v3` to activate the corrected cleanup policy.
- Restricted Windows and macOS/Linux development servers to `127.0.0.1` instead of exposing the folder to the local network by default.
- Revalidated JavaScript syntax, service-worker syntax, manifest JSON, and package contents.

### Additional validation results (2026-12-01)
- Extracted the expression parser into an isolated Node.js harness and tested 14 representative expressions, including arithmetic precedence, brackets, square roots, positive and negative powers, chained powers, factorial, trigonometry in degree mode, logarithm, natural logarithm, constants, GCD, LCM, and percentage. All 14 passed after the unary-minus/power precedence fix.
- Tested rejection of unsupported property access, browser globals, Node.js globals, and array syntax. All tested unsupported inputs were rejected.
- HTML static scan: 200 unique literal IDs, no duplicate IDs. One unresolved literal lookup (`quizSeeStepsBtn`) is created dynamically in the quiz feedback flow.
- Windows and macOS/Linux launchers now bind to loopback only.
- A Chromium headless smoke run could not be completed in this environment, so interactive browser validation remains pending.

### V16.3 mathematics correctness fix (2026-12-01)
- Fixed a genuine expression parsing defect: negative bases written in standard school notation before exponentiation (for example `-2^2`, `2*-3^2`, and `3/-2^2`) previously caused a JavaScript syntax error.
- The expression normalizer now groups unary-negative power expressions before compilation, while preserving operator precedence and right-associative chained powers.
- Regression suite: 14/14 expected-value cases passed, including `-2^2 = -4`, `2*-3^2 = -18`, `3/-2^2 = -0.75`, `(-2)^2 = 4`, and `2^3^2 = 512`.
- Eight tested unsupported inputs (browser globals, Node.js globals, property access, array syntax, and arbitrary function names) were rejected.
- `node --check app.js` and `node --check sw.js` passed; manifest parsed; no duplicate literal HTML IDs found.
- Headless Chromium could not complete in this build environment; full interactive desktop/mobile validation remains open.


## V16.4 Premium Home UI
- Added a premium responsive home dashboard with a custom CSS math illustration, gradient hero, and four quick-launch tool cards.
- Added working shortcuts to Smart Scan, Calculator, Algebra Lab, and Practice tabs.
- Added touch-friendly responsive layouts for narrow phones, tablets, and desktop widths.
- Updated the service-worker cache namespace version to v4 so installed clients can refresh the new home UI.
- Preserved the V16.3 expression parser changes and existing feature element IDs.
- Browser end-to-end testing remains pending; static and regression checks are recorded separately.

### V16.4.1 polish pass
- Updated installed-app title, short name, description, browser theme color, and premium studio background to match the V16.4 visual identity.
- Added visible keyboard focus treatment for the home dashboard actions and reduced hover-only movement on touch devices.

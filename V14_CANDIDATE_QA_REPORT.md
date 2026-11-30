# MathMate V14 Pro Candidate — QA Report

Date: 2026-12-01

## Completed in this build
- Created a separate V14 candidate from the supplied V13 ZIP; original upload remains unchanged.
- Enabled browser zoom (viewport maximum scale 5; user scaling enabled).
- Added mobile safe-area, touch interaction, focus visibility, small-screen spacing, overflow, and reduced-motion CSS.
- Kept existing six-tab bottom navigation and added minimum touch-area sizing.
- Moved Gemini API key out of URL query parameters and into the `x-goog-api-key` request header.
- Stopped saving Gemini API credentials in localStorage; any old app-stored key is cleared at startup in this candidate.
- Updated the Gemini key UI copy to clarify that the app does not persist the key.
- Updated PWA manifest identity/scope for the candidate.
- Isolated the service-worker cache and limited cleanup to this app's cache namespace.
- Updated Windows/macOS/Linux launch scripts to use port 8766.

## Checks passed
- `node --check app.js`
- `node --check sw.js`
- `python -m json.tool manifest.json`
- HTML parsed successfully with lxml.
- No duplicate HTML IDs.
- Required local PWA assets exist.
- Gemini API key URL query parameter not present.
- Gemini API key localStorage write not present.
- Gemini requests use `x-goog-api-key` header.
- Service worker cache cleanup is namespace-scoped.

## Not yet verified
- Real Android/iOS device rendering and install flow.
- Live camera capture and PDF processing on a phone.
- Live Gemini API request with a real key.
- OCR accuracy across Hindi, English, handwritten, and multi-column papers.
- Mathematical correctness across the full school and competitive-exam syllabus.
- Full offline behavior after first install.

## Test environment limitation
A headless Chromium runtime test was attempted, but the execution environment blocked both local HTTP and file navigation (`ERR_BLOCKED_BY_ADMINISTRATOR`). Therefore no claim of successful browser runtime/device testing is made. The candidate should be tested on a real phone and desktop after download.

## Security boundary
The key is not persisted by this front-end app and is sent in a header rather than a URL. A key used in a browser is still available to the browser/user and is not a substitute for a protected server-side proxy. A production public service should add backend proxying, rate limits, quotas, and secret management.

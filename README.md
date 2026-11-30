# MathMate v13 Pro — Class 1–12 & Competitive Exam Maths Solver

## What's New in v13
- **Modular Structure:** Split cleanly into `index.html`, `styles.css`, and `app.js` for easy maintenance.
- **Offline CDN Caching:** `sw.js` caches local assets plus Tailwind, Tesseract OCR, PDF.js, and fonts after first load, with inline CSS fallback.
- **Hindi + English PDF Batch OCR:** Multi-page PDF scanning now uses `hin` / `hin+eng` when Hindi or Bilingual mode is selected.
- **Secure API Key Header:** Gemini API key is sent in the `x-goog-api-key` header (never in URL query params), with 24h cached model discovery sorted by newest version.
- **PWA PNG Icons:** Includes `icon-192.png` and `icon-512.png` for Android & iOS home screens.
- **200-Item History + JSON Backup/Restore:** Export `.txt` notes or `.json` full backup and restore across devices.
- **Accessibility:** `aria-label` attributes added across icon buttons and modals.

## GitHub Pages Deployment
1. Upload all files (`index.html`, `styles.css`, `app.js`, `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`, `icon.svg`) to your GitHub repository.
2. Go to **Settings → Pages → Branch: `main` (`/root`) → Save**.
3. Open your live `https://<username>.github.io/<repo>/` URL on Mobile or Laptop and install as a PWA!

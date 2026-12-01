# MathMate v21 — Class 1–12 & Competitive Exam Maths Solver

## What's Fixed & Included in v21
- **Accurate Math Parser:** `10%3` computes modulo (`1`) while `50%` computes percentage (`0.5`); `-2^-2` (`-0.25`), `SIN(30)`, `√16`, `1,000`, and `tan(90)` (`Undefined`) are handled accurately.
- **Complete Offline PWA Caching:** `sw.js` caches local assets and CDN/OCR resources (including opaque responses) on first load and cleans up all older `mathmate-*` caches cleanly.
- **Class 6–12 NCERT/RBSE/CBSE Bilingual Formulas:** Chapter-wise English + Hindi formula library with search.
- **Automated Test Suite (`tests.js`):** Run `node tests.js` anytime to verify all math solver & parser cases.

## Deployment (GitHub Pages / Laptop)
- **GitHub Pages:** Upload all files to your repository and enable **Settings → Pages → `main` / `/root`**.
- **Laptop:** Double-click `Start-MathMate-Windows.bat` or run `Start-MathMate-Mac-Linux.sh`.

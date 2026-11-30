#!/usr/bin/env bash
cd "$(dirname "$0")"
if command -v python3 >/dev/null 2>&1; then
  (sleep 1 && (open "http://localhost:8765/?v=13" 2>/dev/null || xdg-open "http://localhost:8765/?v=13" 2>/dev/null)) &
  python3 -m http.server 8765
else
  open index.html 2>/dev/null || xdg-open index.html 2>/dev/null
fi

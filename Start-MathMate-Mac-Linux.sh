#!/usr/bin/env bash
cd "$(dirname "$0")"
echo "Starting MathMate V14 Pro Candidate at http://localhost:8766/ ..."
if command -v python3 >/dev/null 2>&1; then
  (sleep 1 && (open "http://localhost:8766/" 2>/dev/null || xdg-open "http://localhost:8766/" 2>/dev/null)) &
  python3 -m http.server 8766
else
  echo "Python 3 is required to run the local web server."
  exit 1
fi

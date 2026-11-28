@echo off
title MathMate v5 Batch PDF Launcher
echo Starting MathMate v5 on http://localhost:8765/?v=5 ...
where python >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=5 || start chrome --app=http://localhost:8765/?v=5 || start http://localhost:8765/?v=5)"
  python -m http.server 8765
) else (
  where py >nul 2>nul
  if %errorlevel%==0 (
    start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=5 || start chrome --app=http://localhost:8765/?v=5 || start http://localhost:8765/?v=5)"
    py -m http.server 8765
  ) else (
    start "" "%~dp0index.html"
  )
)

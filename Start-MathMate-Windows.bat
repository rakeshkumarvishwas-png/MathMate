@echo off
title MathMate v4 Ultimate Launcher
echo Starting MathMate v4 on http://localhost:8765/?v=4 ...
where python >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=4 || start chrome --app=http://localhost:8765/?v=4 || start http://localhost:8765/?v=4)"
  python -m http.server 8765
) else (
  where py >nul 2>nul
  if %errorlevel%==0 (
    start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=4 || start chrome --app=http://localhost:8765/?v=4 || start http://localhost:8765/?v=4)"
    py -m http.server 8765
  ) else (
    start "" "%~dp0index.html"
  )
)

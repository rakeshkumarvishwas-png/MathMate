@echo off
title MathMate v13 Pro Launcher
echo Starting MathMate v13 on http://localhost:8765/?v=13 ...
where python >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=13 || start chrome --app=http://localhost:8765/?v=13 || start http://localhost:8765/?v=13)"
  python -m http.server 8765
) else (
  where py >nul 2>nul
  if %errorlevel%==0 (
    start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=13 || start chrome --app=http://localhost:8765/?v=13 || start http://localhost:8765/?v=13)"
    py -m http.server 8765
  ) else (
    start "" "%~dp0index.html"
  )
)

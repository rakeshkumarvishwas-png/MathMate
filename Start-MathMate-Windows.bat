@echo off
title MathMate v11 Final Pro Launcher
echo Starting MathMate v11 on http://localhost:8765/?v=11 ...
where python >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=11 || start chrome --app=http://localhost:8765/?v=11 || start http://localhost:8765/?v=11)"
  python -m http.server 8765
) else (
  where py >nul 2>nul
  if %errorlevel%==0 (
    start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=11 || start chrome --app=http://localhost:8765/?v=11 || start http://localhost:8765/?v=11)"
    py -m http.server 8765
  ) else (
    start "" "%~dp0index.html"
  )
)

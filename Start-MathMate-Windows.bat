@echo off
title MathMate v10 Complete Launcher
echo Starting MathMate v10 on http://localhost:8765/?v=10 ...
where python >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=10 || start chrome --app=http://localhost:8765/?v=10 || start http://localhost:8765/?v=10)"
  python -m http.server 8765
) else (
  where py >nul 2>nul
  if %errorlevel%==0 (
    start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=10 || start chrome --app=http://localhost:8765/?v=10 || start http://localhost:8765/?v=10)"
    py -m http.server 8765
  ) else (
    start "" "%~dp0index.html"
  )
)

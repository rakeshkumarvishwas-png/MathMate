@echo off
title MathMate v12 CropPro Launcher
echo Starting MathMate v12 on http://localhost:8765/?v=12 ...
where python >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=12 || start chrome --app=http://localhost:8765/?v=12 || start http://localhost:8765/?v=12)"
  python -m http.server 8765
) else (
  where py >nul 2>nul
  if %errorlevel%==0 (
    start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=12 || start chrome --app=http://localhost:8765/?v=12 || start http://localhost:8765/?v=12)"
    py -m http.server 8765
  ) else (
    start "" "%~dp0index.html"
  )
)

@echo off
title MathMate v8 PlotSync Launcher
echo Starting MathMate v8 on http://localhost:8765/?v=8 ...
where python >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=8 || start chrome --app=http://localhost:8765/?v=8 || start http://localhost:8765/?v=8)"
  python -m http.server 8765
) else (
  where py >nul 2>nul
  if %errorlevel%==0 (
    start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8765/?v=8 || start chrome --app=http://localhost:8765/?v=8 || start http://localhost:8765/?v=8)"
    py -m http.server 8765
  ) else (
    start "" "%~dp0index.html"
  )
)

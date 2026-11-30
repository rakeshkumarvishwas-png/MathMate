@echo off
title MathMate V16 MathTool Candidate
cd /d "%~dp0"
echo Starting MathMate V16 MathTool Candidate at http://localhost:8766/ ...
where python >nul 2>nul
if %errorlevel%==0 (
  start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8766/ || start chrome --app=http://localhost:8766/ || start http://localhost:8766/)"
  python -m http.server 8766 --bind 127.0.0.1
) else (
  where py >nul 2>nul
  if %errorlevel%==0 (
    start "" cmd /c "timeout /t 2 >nul & (start msedge --app=http://localhost:8766/ || start chrome --app=http://localhost:8766/ || start http://localhost:8766/)"
    py -m http.server 8766 --bind 127.0.0.1
  ) else (
    echo Python was not found. Please install Python 3 to run the local web server.
    pause
  )
)

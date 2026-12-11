@echo off
rem Starts the HeadsUp server and opens it in your browser.
rem Close this window (or press Ctrl+C) to stop the server.
title HeadsUp server
cd /d "%~dp0"
set PORT=3000

rem Already running? Just open the page.
"%SystemRoot%\System32\curl.exe" -s -f -m 2 http://localhost:3000/healthz >nul 2>nul
if not errorlevel 1 (
  start http://localhost:3000
  exit /b
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js isn't installed or isn't on PATH. Get it from https://nodejs.org
  pause
  exit /b 1
)

rem Open the browser two seconds from now, once the server is up.
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:3000"

node server.js
echo.
echo The server stopped.
pause

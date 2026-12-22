@echo off
title LocoDel - Team 56
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get the LTS version from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist node_modules\@fontsource-variable\bricolage-grotesque (
  echo Installing packages, this takes a minute the first time...
  call npm install --no-audit --no-fund
)
set LOCALDEL_OPEN=1
node app.js
pause

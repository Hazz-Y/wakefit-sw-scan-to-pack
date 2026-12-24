@echo off
title WAKEFIT SW Shop Floor
cd /d "%~dp0"
where node >nul 2>nul || set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul || (echo Node.js 24 or later is required: https://nodejs.org & pause & exit /b 1)
if not exist node_modules (call npm install || (pause & exit /b 1))
call npm run build || (pause & exit /b 1)
start "" cmd /c "ping -n 4 127.0.0.1 >nul & start http://localhost:4200"
node server/index.ts
pause
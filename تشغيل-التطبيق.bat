@echo off
chcp 65001 >nul
cd /d "%~dp0"

node -e "try { require('node:sqlite') } catch { process.exit(1) }" >nul 2>nul
if errorlevel 1 (
  echo يتطلب الخادم Node.js مع SQLite المدمج.
  echo سيتم فتح التطبيق مباشرة بدون سيرفر محلي.
  start "" "%~dp0index.html"
  pause
  exit /b 0
)

start "Cafe POS Server" /min cmd /k "cd /d ""%~dp0"" && node server.cjs"
timeout /t 2 /nobreak >nul
start "" "http://localhost:5510/"
exit /b 0

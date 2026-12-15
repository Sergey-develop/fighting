@echo off
cd /d "%~dp0"
if not exist "dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 goto failed
)
call npm.cmd run preview -- --host 127.0.0.1 --port 4173 --open
if not errorlevel 1 exit /b
:failed
pause

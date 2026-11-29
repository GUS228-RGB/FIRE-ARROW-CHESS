@echo off
rem MARIA OPEN SERVER — hospedagem no Windows (sem Termux). Requer Node.js 22.5 ou superior.
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Node.js nao encontrado ^(22.5 ou superior^). & pause & exit /b 1)
node --no-warnings bin\maria-server.js host
pause

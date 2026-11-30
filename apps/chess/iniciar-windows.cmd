@echo off
rem MARIA OPEN CHESS — inicialização no Windows (sem Termux). Requer Node.js 22.5 ou superior.
rem Feche esta janela (ou pressione Ctrl+C) para encerrar o shell.
chcp 65001 >nul
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Node.js nao encontrado. Instale em https://nodejs.org/ ^(versao 22.5 ou superior^). & pause & exit /b 1)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)" || (echo Precisa do Node.js 22.5 ou superior. & pause & exit /b 1)
if "%PORT%"=="" set PORT=8800
rem O navegador só abre depois de 2 s, para o shell já estar escutando.
start "" cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:%PORT%/"
node --no-warnings src\shell.js
if errorlevel 1 (echo O shell nao iniciou. Verifique se a porta %PORT% esta livre. & pause)

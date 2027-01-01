@echo off
setlocal
cd /d "%~dp0"
echo ==========================================================
echo   PUGLIA HOME RADAR - Pubblicazione Automatica su GitHub
echo ==========================================================
echo.

git remote get-url origin >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo Crea prima un repository vuoto su GitHub ^(es. https://github.com/new -> puglia-home-radar^).
  set /p REPO_URL="Incolla URL repository GitHub (es. https://github.com/vincenzodercole11/puglia-home-radar.git): "
  if "%REPO_URL%"=="" (
    echo Nessun URL inserito. Operazione annullata.
    pause
    exit /b 1
  )
  git remote add origin "%REPO_URL%"
)

git add -A
git commit -m "feat: update Puglia Home Radar BAT & Salento" 2>nul
git push -u origin main

echo.
echo Push completato!
echo Ricorda di verificare su GitHub:
echo 1^) Settings -^> Pages -^> Build and deployment -^> Source: "GitHub Actions"
echo 2^) Settings -^> Secrets and variables -^> Actions -^> aggiungi TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID
echo.
pause

@echo off
cd /d "%~dp0"
echo Avvio Puglia Home Radar (BAT e Salento) in locale...
start "" "http://localhost:5173"
npm run dev

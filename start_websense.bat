@echo off
title WebSense — Automated UI/UX Evaluation & Design Improvement
echo Starting WebSense Backend (FastAPI on port 8000)...
start "WebSense Backend" cmd /k "cd /d %~dp0backend && .\.venv\Scripts\uvicorn.exe main:app --host 127.0.0.1 --port 8000"

timeout /t 3 /nobreak > nul

echo Starting WebSense Frontend (Vite on port 5173)...
start "WebSense Frontend" cmd /k "cd /d %~dp0frontend && npm run dev -- --host 127.0.0.1 --port 5173"

timeout /t 3 /nobreak > nul

echo Opening WebSense in your default browser...
start http://127.0.0.1:5173/

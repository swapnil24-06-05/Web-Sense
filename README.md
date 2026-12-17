# WebSense — Automated UI/UX Evaluation & Design Improvement (FYP 2026)

A full-stack hybrid UI/UX evaluation platform combining computer vision, DOM structural analysis, deterministic usability rules (WCAG 2.1, Nielsen's 10 Heuristics, Fitts's Law, Gestalt principles), grounded AI reasoning, and empirical research validation (Ablation, Cohen's Kappa, SUS).

## Quick Start (1-Click on Windows)
Double-click **`start_websense.bat`** in `c:\Users\Dell\Desktop\Delta SP\`.
It starts both servers and opens **http://127.0.0.1:5173/** in your browser.

## Manual Start (Two Terminals)
### Terminal 1 — Backend (FastAPI + SQLite + Playwright)
```powershell
cd "c:\Users\Dell\Desktop\Delta SP\backend"
.\.venv\Scripts\uvicorn.exe main:app --host 127.0.0.1 --port 8000
```

### Terminal 2 — Frontend (React + Vite + Tailwind CSS)
```powershell
cd "c:\Users\Dell\Desktop\Delta SP\frontend"
npm run dev -- --host 127.0.0.1 --port 5173
```

Then open **http://127.0.0.1:5173/** in Chrome, Edge, or Firefox.

## Key Features
- **Authentication & Security:** Sign Up / Sign In, 6-digit Two-Factor Authentication (2FA), Google Sign-In, PBKDF2 password hashing, brute-force lockout, and SQLite security audit logs.
- **4-Stage Evaluation Pipeline:** Screenshot upload, live URL capture (headless Chromium via Playwright), HTML paste, or 1-click Worked Example.
- **Visual Inspector & Simple Fixes:** Interactive bounding boxes, Saliency Heatmap overlay, Auto-Tour mode, Zoom (`100%–150%`), plain-English problem explanations, and Before/After Fix Simulator.
- **Branded PDF Export:** Formatted report with WebSense logo and Strategic UX Recommendations.
- **Leo UX Assistant:** Context-aware chatbot with live audit awareness and quick-navigation actions.
- **Validation Lab:** Expert Agreement calculator (Precision, Recall, F1, Cohen's Kappa) and 10-item System Usability Scale (SUS) tracker.

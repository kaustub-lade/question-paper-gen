@echo off
title NeuroGen AI - Runner
echo ===================================================
echo 🚀 Starting NeuroGen AI...
echo ===================================================

echo.
echo [1/2] Starting Backend Server (Flask)...
cd backend
start "NeuroGen Backend (Flask)" python app.py
cd ..

echo.
echo [2/2] Starting Frontend Server (Vite)...
cd frontend
start "NeuroGen Frontend (Vite)" npm run dev
cd ..

echo.
echo ===================================================
echo ⏳ Waiting for servers to initialize...
timeout /t 5 >nul

echo 🌐 Opening application in browser...
start http://localhost:5173

echo.
echo ===================================================
echo ✅ System Online!
echo Keep this window open. Close the other windows to stop.
echo ===================================================
pause

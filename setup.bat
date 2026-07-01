@echo off
title NeuroGen AI - Setup Wizard
echo ===================================================
echo 🛠️  Setting up NeuroGen AI...
echo ===================================================

echo.
echo [1/2] Installing Backend Dependencies...
cd backend
pip install -r requirements.txt
if %errorlevel% neq 0 (
    echo ❌ Backend setup failed! Ensure Python and Pip are installed.
    pause
    exit /b %errorlevel%
)
cd ..

echo.
echo [2/2] Installing Frontend Dependencies...
cd frontend
call npm install
if %errorlevel% neq 0 (
    echo ❌ Frontend setup failed! Ensure Node.js and NPM are installed.
    pause
    exit /b %errorlevel%
)
cd ..

echo.
echo ===================================================
echo ✅ Setup complete! You can now run the app.
echo ===================================================
pause

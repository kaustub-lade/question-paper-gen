@echo off
title OCR Setup Checker - Question Paper Generator

echo ===================================================
echo 📋 OCR Setup Verification
echo ===================================================
echo.

echo Checking for Tesseract OCR...
where tesseract >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo ✅ Tesseract OCR is installed
    tesseract --version
    echo.
) else (
    echo ❌ Tesseract OCR is NOT installed
    echo.
    echo Please install Tesseract OCR:
    echo 1. Download from: https://github.com/UB-Mannheim/tesseract/wiki
    echo 2. Run installer (default path: C:\Program Files\Tesseract-OCR)
    echo 3. Add to PATH or update analyzer.py with the installation path
    echo.
    echo See backend\OCR_SETUP.md for detailed instructions
    echo.
)

echo Checking for Poppler (PDF to Image)...
where pdfinfo >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo ✅ Poppler is installed
    pdfinfo -v
    echo.
) else (
    echo ❌ Poppler is NOT installed (optional, needed for PDF OCR)
    echo.
    echo To enable PDF OCR:
    echo 1. Download from: https://github.com/oschwartz10612/poppler-windows/releases/
    echo 2. Extract to C:\Program Files\poppler
    echo 3. Add C:\Program Files\poppler\Library\bin to PATH
    echo.
    echo Note: PDF text extraction will still work without Poppler
    echo       Poppler is only needed for scanned/image-based PDFs
    echo.
)

echo Checking Python OCR dependencies...
python -c "import pytesseract, PIL, pdf2image; print('✅ Python OCR libraries installed')" 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ❌ Python OCR libraries not installed
    echo.
    echo Installing Python dependencies...
    pip install pytesseract Pillow pdf2image
    echo.
)

echo ===================================================
echo 📝 Summary
echo ===================================================
echo.
echo For the OCR feature to work properly, you need:
echo   1. ✓ Tesseract OCR (Required for image text extraction)
echo   2. ✓ Python libraries: pytesseract, Pillow, pdf2image
echo   3. ○ Poppler (Optional, for scanned PDF OCR)
echo.
echo If any items are missing, please install them before using OCR.
echo See OCR_SETUP.md and OCR_FEATURE_GUIDE.md for more information.
echo.
echo ===================================================
pause

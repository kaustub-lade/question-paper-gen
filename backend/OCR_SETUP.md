# OCR Setup Instructions

This application uses Tesseract OCR to extract text from syllabus images. Follow these steps to set up OCR functionality:

## Prerequisites

### Windows
1. Download Tesseract OCR installer from: https://github.com/UB-Mannheim/tesseract/wiki
2. Run the installer (tesseract-ocr-w64-setup-v5.x.x.exe)
3. During installation, note the installation path (default: `C:\Program Files\Tesseract-OCR`)
4. Add Tesseract to your system PATH:
   - Right-click "This PC" → Properties → Advanced system settings
   - Click "Environment Variables"
   - Under "System variables", find "Path" and click "Edit"
   - Add: `C:\Program Files\Tesseract-OCR`
   - Click OK and restart your terminal

Or set the path in your Python code:
```python
# Add to backend/app.py or backend/services/analyzer.py
import pytesseract
pytesseract.pytesseract.tesseract_cmd = r'C:\Program Files\Tesseract-OCR\tesseract.exe'
```

### Linux (Ubuntu/Debian)
```bash
sudo apt update
sudo apt install tesseract-ocr
sudo apt install libtesseract-dev
```

### macOS
```bash
brew install tesseract
```

## Python Dependencies

Already included in `requirements.txt`:
- `pytesseract` - Python wrapper for Tesseract
- `Pillow` - Image processing library
- `pdf2image` - Convert PDF pages to images for OCR

Install with:
```bash
pip install -r requirements.txt
```

## For PDF OCR (Additional)

### Windows
Download and install Poppler:
1. Go to: https://github.com/oschwartz10612/poppler-windows/releases/
2. Download the latest release (poppler-xx.xx.x.zip)
3. Extract to `C:\Program Files\poppler`
4. Add `C:\Program Files\poppler\Library\bin` to your PATH

### Linux
```bash
sudo apt install poppler-utils
```

### macOS
```bash
brew install poppler
```

## Verify Installation

Test Tesseract:
```bash
tesseract --version
```

Test in Python:
```python
import pytesseract
from PIL import Image

# Test OCR
img = Image.open('test_image.png')
text = pytesseract.image_to_string(img)
print(text)
```

## Supported File Formats

- **Images**: PNG, JPG, JPEG, BMP, TIFF, GIF
- **Documents**: PDF (with OCR)

## Troubleshooting

### Error: "tesseract is not installed or it's not in your PATH"
- Make sure Tesseract is installed and added to your system PATH
- On Windows, set the tesseract command path explicitly in the code

### Poor OCR Accuracy
- Use high-resolution images (300 DPI recommended)
- Ensure good contrast between text and background
- Avoid skewed or rotated images

### PDF OCR Not Working
- Install Poppler for PDF to image conversion
- Check that poppler binaries are in your PATH

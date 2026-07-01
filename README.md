# Question Paper Generator with OCR Support

An AI-powered question paper generator that uses machine learning to analyze syllabi and previous year questions (PYQs) to generate intelligent, balanced question papers.

## 🆕 New Features

### Syllabus OCR (Optical Character Recognition)
- **Drag & Drop Support**: Upload syllabus images directly
- **Automatic Text Extraction**: Extract text from images and PDFs using Tesseract OCR
- **Multi-format Support**: PNG, JPG, JPEG, BMP, TIFF, GIF, PDF
- **Editable Output**: Review and edit extracted text before analysis
- **Real-time Processing**: Instant feedback with loading indicators

## Features

- 📄 Upload syllabus as text or image
- 📚 Analyze Previous Year Question Papers (PDFs)
- 🤖 AI-powered topic extraction and analysis
- 🎯 Smart question allocation based on topic importance
- 📊 Multiple exam templates (Mumbai University ESE, Standard ABC, etc.)
- 🎨 Beautiful, modern UI with glassmorphism design
- 💬 Interactive chat agent for customization
- 📥 Export question papers as PDF

## Quick Start

### Prerequisites

1. **Python 3.8+**
2. **Node.js 16+** (for frontend development)
3. **Tesseract OCR** (for image text extraction)
   - See [OCR_SETUP.md](backend/OCR_SETUP.md) for installation instructions

### Installation

1. **Clone the repository**
```bash
cd Question-Paper-Generator-main
```

2. **Install Backend Dependencies**
```bash
pip install -r backend/requirements.txt
```

3. **Set up Environment Variables**
Create a `.env` file in the backend directory:
```env
GROQ_API_KEY=your_groq_api_key_here
```

4. **Check OCR Setup (Windows)**
```bash
check_ocr_setup.bat
```

Or manually verify:
```bash
tesseract --version
```

If Tesseract is not installed, follow instructions in [backend/OCR_SETUP.md](backend/OCR_SETUP.md)

5. **Configure Frontend**
Edit `frontend/.env`:
```env
# For local development
VITE_API_BASE_URL=http://localhost:5000/api

# For production
# VITE_API_BASE_URL=https://your-backend-url.com/api
```

### Running the Application

#### Option 1: Quick Start (Windows)
```bash
run_app.bat
```

#### Option 2: Manual Start

**Terminal 1 - Backend:**
```bash
cd backend
python app.py
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm install
npm run dev
```

## Usage

### 1. Upload Syllabus

**Method A: OCR (Image/PDF)**
- Drag and drop your syllabus image into the upload zone
- Wait for automatic text extraction
- Review and edit the extracted text

**Method B: Manual Text Entry**
- Type or paste syllabus text directly into the textarea

### 2. Select Exam Template
Choose from:
- Auto-detect from Reference PDF
- ESE — Mumbai University (60/100 Marks)
- Standard 3-Section (ABC)

### 3. Upload Reference Files
- **PYQs (Required)**: Previous year question papers (PDFs)
- **Reference Pattern (Optional)**: Sample question paper for pattern detection

### 4. Analyze & Generate
- Click "Start Designing"
- Wait for AI analysis
- Customize in the Studio page
- Generate and download PDF

## Project Structure

```
Question-Paper-Generator-main/
├── backend/
│   ├── app.py                 # Flask API server
│   ├── requirements.txt       # Python dependencies
│   ├── services/
│   │   ├── analyzer.py        # Syllabus analysis + OCR
│   │   ├── generator.py       # Question generation
│   │   ├── pdf_maker.py       # PDF creation
│   │   └── chat_agent.py      # Interactive chat
│   └── OCR_SETUP.md          # OCR installation guide
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── HomePage.jsx
│   │   │   ├── UploadPage.jsx # Updated with OCR support
│   │   │   └── StudioPage.jsx
│   │   └── components/
│   ├── .env                   # Frontend config
│   └── vite.config.js
├── OCR_FEATURE_GUIDE.md      # OCR feature documentation
├── check_ocr_setup.bat       # OCR setup checker (Windows)
└── run_app.bat               # Quick start script (Windows)
```

## API Endpoints

### POST `/api/extract-text`
Extract text from image/PDF using OCR
- **Input**: multipart/form-data with `file`
- **Output**: `{ "text": "...", "filename": "..." }`

### POST `/api/analyze`
Analyze syllabus and PYQs
- **Input**: FormData with `syllabus_text`, `pyq_files`, optional `syllabus_file`
- **Output**: Analysis results with topic extraction

### POST `/api/generate`
Generate question paper
- **Input**: JSON with allocation and pattern
- **Output**: Generated paper text

### POST `/api/download-pdf`
Export as PDF
- **Input**: JSON with content and formatting
- **Output**: PDF file

### POST `/api/chat`
Interactive chat for customization
- **Input**: JSON with message and context
- **Output**: AI response with optional pattern updates

## OCR Configuration

### Windows
If Tesseract is not in PATH, update `backend/services/analyzer.py`:
```python
import pytesseract
pytesseract.pytesseract.tesseract_cmd = r'C:\Program Files\Tesseract-OCR\tesseract.exe'
```

### Linux/macOS
Tesseract should work automatically if installed via package manager.

## Technologies Used

### Backend
- Flask (Web framework)
- Groq AI (LLM for content generation)
- PyTesseract (OCR)
- Pillow (Image processing)
- pdf2image (PDF to image conversion)
- LangChain (Document processing)

### Frontend
- React + Vite
- Modern JavaScript (ES6+)
- CSS3 with Glassmorphism
- Canvas API for animations

## Troubleshooting

### OCR Issues
- **"Tesseract not installed"**: Install Tesseract and add to PATH
- **Poor text extraction**: Use higher resolution images (300+ DPI)
- **PDF OCR fails**: Install Poppler for PDF support

See [OCR_SETUP.md](backend/OCR_SETUP.md) for detailed troubleshooting.

### Backend Issues
- **GROQ_API_KEY missing**: Set environment variable in `.env`
- **Port already in use**: Change port in `backend/app.py`

### Frontend Issues
- **Cannot connect to backend**: Check `frontend/.env` for correct API URL
- **CORS errors**: Verify CORS is enabled in backend

## Documentation

- [OCR Setup Guide](backend/OCR_SETUP.md) - Detailed OCR installation instructions
- [OCR Feature Guide](OCR_FEATURE_GUIDE.md) - How to use the OCR feature
- [Frontend README](frontend/README.md) - Frontend-specific documentation

## Contributing

Contributions are welcome! Please:
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

MIT License - see LICENSE file for details

## Support

For issues or questions:
1. Check the documentation files
2. Review troubleshooting sections
3. Open an issue on GitHub

## Roadmap

- [x] Basic question paper generation
- [x] OCR support for syllabus images
- [x] Drag and drop upload
- [ ] Multi-language OCR support
- [ ] Batch processing
- [ ] Advanced image preprocessing
- [ ] Question bank management
- [ ] Export to multiple formats (DOCX, LaTeX)

---

**Made with ❤️ using AI and OCR technology**

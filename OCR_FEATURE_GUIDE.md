# Syllabus OCR Feature - User Guide

## Overview

The Question Paper Generator now supports automatic text extraction from syllabus images using OCR (Optical Character Recognition). You can now upload syllabus images directly instead of manually typing or copying text.

## How to Use

### Method 1: Drag and Drop
1. Navigate to the "Upload" page
2. Locate the "Syllabus" section with the drag-and-drop zone
3. Drag your syllabus image (PNG, JPG, etc.) or PDF directly into the drop zone
4. Wait for the OCR extraction to complete (you'll see a loading indicator)
5. Review and edit the extracted text in the textarea below
6. Proceed with analysis

### Method 2: File Browser
1. Click on the drag-and-drop zone
2. Select your syllabus image or PDF from the file browser
3. Wait for OCR extraction
4. Review and edit the extracted text
5. Proceed with analysis

### Method 3: Manual Text Entry
- You can still paste or type syllabus text directly in the textarea
- No file upload needed for manual entry

## Supported File Formats

- **Image Files**: PNG, JPG, JPEG, BMP, TIFF, GIF
- **Document Files**: PDF

## Tips for Better OCR Accuracy

1. **Use High-Quality Images**
   - Resolution: 300 DPI or higher recommended
   - Clear, unblurred text
   - Good lighting and contrast

2. **Image Preparation**
   - Ensure text is horizontal (not rotated)
   - Avoid shadows or glare
   - Use black text on white background when possible

3. **For PDF Files**
   - Born-digital PDFs work best
   - Scanned PDFs are supported but may have lower accuracy
   - Multi-page PDFs are fully supported

4. **Review Extracted Text**
   - Always review the extracted text for accuracy
   - Edit any mistakes in the textarea before analysis
   - OCR accuracy varies based on image quality

## Features

### ✅ Real-time Extraction
- Instant text extraction from images
- Progress indicator during processing
- No page refresh required

### ✅ Edit Capabilities
- Edit extracted text before analysis
- Add or remove content as needed
- Manual text entry still supported

### ✅ File Management
- View uploaded filename
- Upload different files easily
- Clear and re-upload functionality

### ✅ Smart Processing
- Automatic file type detection
- Falling back to standard PDF extraction when applicable
- Page-by-page processing for multi-page PDFs

## Example Workflow

```
1. Upload syllabus image (e.g., syllabus.jpg)
   ↓
2. OCR extracts text automatically
   ↓
3. Review and edit extracted text
   ↓
4. Upload PYQ PDFs
   ↓
5. Select exam template
   ↓
6. Click "Start Designing"
   ↓
7. AI generates question paper
```

## Troubleshooting

### "Error extracting text from image"
- Check that Tesseract OCR is installed (see OCR_SETUP.md)
- Verify the image file is not corrupted
- Try a different image format

### Poor Text Extraction Quality
- Use a higher resolution image
- Ensure good contrast and lighting
- Try preprocessing the image (crop, enhance contrast)

### PDF Not Working
- Ensure Poppler is installed (see OCR_SETUP.md)
- Try converting PDF to images first
- Check if PDF is password-protected

## Backend API

### Endpoint: `/api/extract-text`
Extracts text from uploaded image or PDF files.

**Method**: POST  
**Content-Type**: multipart/form-data

**Parameters**:
- `file`: The image or PDF file to extract text from

**Response**:
```json
{
  "text": "Extracted syllabus content...",
  "filename": "syllabus.jpg"
}
```

**Error Response**:
```json
{
  "error": "Error message"
}
```

## Security Notes

- Files are temporarily stored during processing
- All files are deleted immediately after text extraction
- No permanent storage of uploaded files
- OCR processing happens server-side

## Performance

- **Small images (< 1MB)**: ~2-5 seconds
- **Medium images (1-5MB)**: ~5-10 seconds
- **Large PDFs (> 5MB)**: ~10-30 seconds
- Processing time varies based on:
  - File size
  - Image resolution
  - Number of pages (for PDFs)
  - Server performance

## Future Enhancements

Planned improvements:
- [ ] Batch upload multiple syllabus files
- [ ] Language selection (currently English only)
- [ ] Image preprocessing options
- [ ] OCR confidence scores
- [ ] Direct camera capture support

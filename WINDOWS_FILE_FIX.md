# Windows File Permission Fix

## Issue
When uploading images for OCR extraction, you may encounter:
```
Error extracting text: [Errno 13] Permission denied: 'C:\\Users\\...\\Temp\\filename.PNG'
```

## Root Cause
Windows file locking prevents reading/deleting files that are still being written or accessed by another process.

## Fixes Applied

### 1. Unique Filenames (Prevents Conflicts)
- Each uploaded file now gets a unique UUID prefix
- Example: `abc123_Capture.PNG` instead of `Capture.PNG`
- Prevents conflicts when multiple files are uploaded quickly

### 2. Explicit File Closing
- All file streams are explicitly closed after saving
- Image objects are properly closed after OCR processing
- PDF images are cleaned up page-by-page

### 3. Retry Logic
- File deletion now retries up to 3 times with increasing delays
- Handles cases where Windows hasn't released the file lock yet
- Gracefully logs warnings if deletion fails (temp files auto-cleanup later)

### 4. Better Error Messages
- Frontend now shows user-friendly error messages
- Distinguishes between permission errors and other issues
- Provides actionable guidance (e.g., "try again" vs "check OCR setup")

## Code Changes

### Backend ([backend/app.py](backend/app.py))
```python
# Before
temp_path = os.path.join(tempfile.gettempdir(), filename)
file.save(temp_path)
# ... process ...
os.remove(temp_path)

# After
unique_filename = f"{uuid.uuid4().hex}_{filename}"
temp_path = os.path.join(tempfile.gettempdir(), unique_filename)
file.save(temp_path)
file.stream.close()  # Explicit close
time.sleep(0.1)      # Brief delay for Windows
# ... process ...
# Retry logic for removal
for attempt in range(3):
    try:
        os.remove(temp_path)
        break
    except PermissionError:
        time.sleep(0.1 * attempt)
```

### Analyzer ([backend/services/analyzer.py](backend/services/analyzer.py))
```python
# Image processing with explicit cleanup
img = Image.open(file_path)
try:
    text = pytesseract.image_to_string(img, lang='eng')
    return text
finally:
    img.close()  # Always close the image
```

## Testing

### Test the Fix:
1. Restart the backend server:
```bash
cd backend
python app.py
```

2. Try uploading the same image that previously failed
3. If it still fails, try these troubleshooting steps:

## Troubleshooting

### If Error Persists:

#### 1. Check Antivirus/Security Software
Some antivirus programs lock files during scanning:
- Add `%TEMP%` folder to exceptions
- Or temporarily disable real-time scanning for testing

#### 2. Clear Temp Folder
```bash
# In PowerShell as Administrator
Remove-Item "$env:TEMP\*" -Force -Recurse -ErrorAction SilentlyContinue
```

#### 3. Use Different Temp Location
Edit `backend/app.py` to use a different temp folder:
```python
import os
# Add at top of app.py
UPLOAD_FOLDER = os.path.join(os.getcwd(), 'temp_uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# Change in extract_text():
temp_path = os.path.join(UPLOAD_FOLDER, unique_filename)
```

#### 4. Check File in Use
```bash
# Check if file is locked
handle64.exe C:\Users\...\Temp\
```

Download handle64 from: https://docs.microsoft.com/en-us/sysinternals/

#### 5. Run Backend as Administrator
Right-click `cmd` → Run as Administrator, then:
```bash
cd backend
python app.py
```

#### 6. Try a Different Image Format
- Convert PNG to JPG
- Use smaller images (< 5MB)
- Try a screenshot instead of a saved file

## Prevention Tips

1. **Close Other Programs**: Close image viewers/editors that might lock files
2. **Use Fresh Screenshots**: Take new screenshots instead of saving/reopening
3. **Smaller Images**: Use compressed or lower-resolution images when possible
4. **Stable Network**: If using cloud storage, ensure files are fully synced

## Verification

To verify the fix worked:
1. Upload an image
2. Check backend logs for: `✓ Text extracted successfully`
3. No permission errors in console
4. Text appears in the textarea

## Additional Resources

- [Windows File Locking](https://docs.microsoft.com/en-us/troubleshoot/windows-server/backup-and-storage/file-locking-violations)
- [Python tempfile module](https://docs.python.org/3/library/tempfile.html)
- [OCR Setup Guide](backend/OCR_SETUP.md)

## Development Notes

### Why This Happens on Windows
Windows uses "exclusive file locks" by default, preventing other processes from accessing files being written. Linux/macOS are more permissive.

### UUID Approach Benefits
- Thread-safe (multiple simultaneous uploads)
- No race conditions
- Predictable cleanup
- Easy to debug (unique names in logs)

### Performance Impact
- Minimal: ~100ms delay total per file
- Much better than retry loops or user errors
- Temp files auto-cleanup by OS eventually

## Rollback

If you need to revert to the previous version:
```bash
git checkout HEAD~1 backend/app.py backend/services/analyzer.py
```

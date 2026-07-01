# 🔐 Login System & Analysis History

## Features Added

### 1. **Login Authentication**
- Simple admin authentication
- Credentials: `admin` / `123`
- Session persistence with localStorage

### 2. **Notebooks (NotebookLM-style)**
- All analyses are automatically saved as "notebooks"
- View history of all uploaded syllabi and analyses
- Resume previous analysis without re-uploading
- Delete old analyses

### 3. **Analysis Storage**
- Stored in JSON format at `backend/notebooks/`
- Each analysis includes:
  - Syllabus text
  - Analysis data (topics, priorities, frequencies)
  - Paper pattern used
  - Number of PYQs uploaded
  - Creation and update timestamps

## How to Use

### First Time Setup
1. Start the backend:
   ```bash
   cd backend
   python app.py
   ```

2. Start the frontend (in a separate terminal):
   ```bash
   cd frontend
   npm run dev
   ```

3. Open browser and visit the URL shown by Vite (usually http://localhost:5173)

### Login
1. You'll see the login page first
2. Enter credentials:
   - **Username**: `admin`
   - **Password**: `123`
3. Click "Login"

### Notebooks Dashboard
After login, you'll see:
- **My Notebooks**: All your saved analyses
- **+ New Analysis**: Upload new syllabus and PYQs
- **Logout**: Exit the system

### Creating a New Analysis
1. Click "New Analysis"
2. Upload syllabus (text or drag & drop image)
3. Upload PYQ PDFs
4. Click "Analyze"
5. Analysis is **automatically saved** to notebooks

### Resuming Previous Analysis
1. From notebooks dashboard, click any saved notebook card
2. Click "Open"
3. Continue generating questions from that analysis

### Deleting Old Analyses
1. Click "Delete" on any notebook card
2. Confirm deletion

## File Structure

```
backend/
  notebooks/          # JSON storage for all saved analyses
    <uuid>.json       # Individual notebook files
    
frontend/
  src/
    pages/
      LoginPage.jsx   # Login screen
      NotebooksPage.jsx  # Dashboard showing all notebooks
      UploadPage.jsx   # Updated to auto-save analyses
      StudioPage.jsx  # Question generation (unchanged)
```

## Default Credentials

**Username**: `admin`  
**Password**: `123`

> **Note**: This is a simple authentication system for demo purposes. For production, implement proper authentication with hashed passwords and secure sessions.

## Data Format

Each notebook JSON file contains:
```json
{
  "id": "unique-uuid",
  "title": "Analysis - 3/12/2026",
  "created_at": "2026-03-12T10:30:00",
  "updated_at": "2026-03-12T10:30:00",
  "api_key": "",
  "analysis_data": {
    "syllabus_topics": [...],
    "priority_scores": {...},
    "frequency": {...},
    "default_allocation": {...}
  },
  "pattern": {...},
  "syllabus_text": "...",
  "pyq_count": 3,
  "topic_count": 5,
  "topics": ["Module 1", "Module 2", ...]
}
```

## Tips

- **Analysis names** are automatically generated from syllabus filename and date
- **All analyses** persist across browser sessions
- **Delete notebooks** you no longer need to keep dashboard clean
- **No limit** on number of notebooks (stored as JSON files)

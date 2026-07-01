import { useState, useRef } from 'react';


const API_BASE = import.meta.env.VITE_API_BASE_URL || 'https://question-paper-generator-jg4p.onrender.com/api';

const TEMPLATES = {
  auto: {
    label: 'Auto-detect from Reference PDF',
    pattern: null,
  },
  ese_mu: {
    label: 'ESE — Mumbai University (60 / 100 Marks)',
    pattern: {
      'Q1': {
        description: 'Two sub-questions (a & b) of 10 marks each',
        marks_per_question: 20,
        total_questions: 1,
        questions_to_attempt: 1,
      },
      'Q2': {
        description: 'Two sub-questions (a & b) of 10 marks each',
        marks_per_question: 20,
        total_questions: 1,
        questions_to_attempt: 1,
      },
      'Q3': {
        description: 'Two sub-questions (a & b) of 10 marks each',
        marks_per_question: 20,
        total_questions: 1,
        questions_to_attempt: 1,
      },
      'Q4': {
        description: 'Two sub-questions (a & b) of 10 marks each',
        marks_per_question: 20,
        total_questions: 1,
        questions_to_attempt: 1,
      },
      'Q5': {
        description: 'Two sub-questions (a & b) of 10 marks each',
        marks_per_question: 20,
        total_questions: 1,
        questions_to_attempt: 1,
      },
    },
    info: 'Total: 100 marks on paper · Attempt any 3 question sets = 60 marks',
  },
  default: {
    label: 'Standard 3-Section (ABC)',
    pattern: {
      'Section A': { description: 'Brief Answer', marks_per_question: 5, total_questions: 4, questions_to_attempt: 4 },
      'Section B': { description: 'Short Answer', marks_per_question: 5, total_questions: 6, questions_to_attempt: 4 },
      'Section C': { description: 'Long Answer', marks_per_question: 10, total_questions: 4, questions_to_attempt: 2 },
    },
  },
};

export default function UploadPage({ onNavigate, onAnalysisComplete, showLoader, hideLoader }) {
  const [syllabusText, setSyllabusText] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('ese_mu');
  const [difficulty, setDifficulty] = useState('medium');
  const [questionType, setQuestionType] = useState(50); // 0=Pure Conceptual, 100=Pure Application
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [syllabusFileName, setSyllabusFileName] = useState('');
  const pyqRef = useRef(null);
  const refRef = useRef(null);
  const syllabusFileRef = useRef(null);

  const handleSyllabusFileUpload = async (file) => {
    if (!file) return;

    const validExtensions = ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'gif', 'pdf'];
    const fileExt = file.name.toLowerCase().split('.').pop();
    
    if (!validExtensions.includes(fileExt)) {
      alert('Please upload an image (PNG, JPG, etc.) or PDF file');
      return;
    }

    setIsExtracting(true);
    setSyllabusFileName(file.name);
    
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch(`${API_BASE}/extract-text`, {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setSyllabusText(data.text);
      
      // Show success message briefly
      if (data.text && data.text.length > 0) {
        console.log('✅ Text extracted successfully');
      }
    } catch (err) {
      console.error('OCR Error:', err);
      
      let errorMessage = 'Error extracting text: ';
      if (err.message.includes('Permission') || err.message.includes('access')) {
        errorMessage += 'File access error. Please try again or use a different file.';
      } else if (err.message.includes('tesseract')) {
        errorMessage += 'OCR engine not configured. Please check OCR_SETUP.md';
      } else {
        errorMessage += err.message;
      }
      
      alert(errorMessage);
      setSyllabusFileName('');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleSyllabusFileUpload(files[0]);
    }
  };

  const handleFileSelect = (e) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleSyllabusFileUpload(files[0]);
    }
  };

  const handleAnalyze = async () => {
    const pyqFiles = pyqRef.current?.files;
    const referenceFile = refRef.current?.files?.[0];

    if (!syllabusText || !pyqFiles || pyqFiles.length === 0) {
      alert('Please fill in Syllabus and at least one PYQ PDF.');
      return;
    }

    showLoader('Initializing Neural Analysis...');

    const formData = new FormData();
    formData.append('api_key', '');
    formData.append('syllabus_text', syllabusText);
    for (let i = 0; i < pyqFiles.length; i++) {
      formData.append('pyq_files', pyqFiles[i]);
    }
    if (referenceFile) {
      formData.append('reference_file', referenceFile);
    }

    try {
      const response = await fetch(`${API_BASE}/analyze`, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error);

      // Use template pattern, or auto-detected from backend, or default
      let pattern;
      if (selectedTemplate === 'auto') {
        pattern = data.paper_pattern || TEMPLATES.default.pattern;
      } else {
        pattern = TEMPLATES[selectedTemplate]?.pattern || TEMPLATES.default.pattern;
      }

      // Save notebook for history
      showLoader('Saving Analysis...');
      const notebookData = {
        title: syllabusFileName || `Analysis - ${new Date().toLocaleDateString()}`,
        api_key: '',
        analysis_data: data,
        pattern: pattern,
        syllabus_text: syllabusText,
        pyq_count: pyqFiles.length,
        difficulty: difficulty,
        question_type: questionType
      };

      const saveResponse = await fetch(`${API_BASE}/notebooks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notebookData)
      });
      const savedNotebook = await saveResponse.json();

      onAnalysisComplete({
        apiKey: '',
        analysisData: data,
        currentPattern: pattern,
        notebookId: savedNotebook.id,
        difficulty: difficulty,
        questionType: questionType
      });
    } catch (err) {
      alert(err.message);
    } finally {
      hideLoader();
    }
  };

  const currentTemplate = TEMPLATES[selectedTemplate];

  return (
    <div className="landing-container">

      <div className="hero-section">
        <h2 className="hero-title">Design Intelligent Question Papers.</h2>
        <p className="hero-subtitle">Upload your syllabus and let AI architect the perfect exam.</p>

        <div className="upload-card">

          {/* Template Selector */}
          <div className="input-group">
            <label>Exam Template</label>
            <select
              className="glass-input"
              value={selectedTemplate}
              onChange={(e) => setSelectedTemplate(e.target.value)}
            >
              {Object.entries(TEMPLATES).map(([key, tmpl]) => (
                <option key={key} value={key}>{tmpl.label}</option>
              ))}
            </select>
          </div>

          {/* Difficulty Selector */}
          <div className="input-group">
            <label>Difficulty Level</label>
            <div className="difficulty-selector">
              <button
                className={`difficulty-btn ${difficulty === 'easy' ? 'active' : ''}`}
                onClick={() => setDifficulty('easy')}
              >
                😊 Easy
              </button>
              <button
                className={`difficulty-btn ${difficulty === 'medium' ? 'active' : ''}`}
                onClick={() => setDifficulty('medium')}
              >
                🎯 Medium
              </button>
              <button
                className={`difficulty-btn ${difficulty === 'hard' ? 'active' : ''}`}
                onClick={() => setDifficulty('hard')}
              >
                🔥 Hard
              </button>
            </div>
          </div>

          {/* Question Type Slider */}
          <div className="input-group">
            <label>
              Question Style: {' '}
              <span style={{ 
                color: questionType < 40 ? '#00f3ff' : questionType > 60 ? '#bc00ff' : '#888',
                fontWeight: 'bold'
              }}>
                {questionType < 30 ? 'Pure Conceptual' : 
                 questionType < 50 ? 'Concept-Heavy' : 
                 questionType < 70 ? 'Balanced' : 
                 questionType < 85 ? 'Application-Heavy' : 'Pure Application'}
              </span>
            </label>
            <div className="slider-container">
              <span className="slider-label">💡 Conceptual</span>
              <input
                type="range"
                min="0"
                max="100"
                value={questionType}
                onChange={(e) => setQuestionType(parseInt(e.target.value))}
                className="question-type-slider"
                style={{
                  background: `linear-gradient(to right, #00f3ff 0%, #bc00ff ${questionType}%, rgba(255,255,255,0.1) ${questionType}%)`
                }}
              />
              <span className="slider-label">🚀 Application</span>
            </div>
            <div className="slider-description">
              {questionType < 30 && 'Focus on definitions, theories, and basic understanding'}
              {questionType >= 30 && questionType < 50 && 'Mostly theory with some practical examples'}
              {questionType >= 50 && questionType < 70 && 'Equal mix of theory and real-world scenarios'}
              {questionType >= 70 && questionType < 85 && 'Heavy emphasis on practical applications and problem-solving'}
              {questionType >= 85 && 'Pure scenario-based questions requiring deep analysis'}
            </div>
          </div>

          {currentTemplate?.pattern && (
            <div style={{ padding: '0.6rem 0' }}>
              <div style={{
                display: 'flex',
                gap: '0.5rem',
                flexWrap: 'wrap',
              }}>
                {Object.entries(currentTemplate.pattern).map(([name, d]) => (
                  <span key={name} style={{
                    background: 'rgba(0, 243, 255, 0.1)',
                    border: '1px solid rgba(0, 243, 255, 0.25)',
                    color: '#00f3ff',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                  }}>
                    {name}: {d.marks_per_question}m × {d.questions_to_attempt}
                  </span>
                ))}
              </div>
              {currentTemplate.info && (
                <div style={{
                  color: '#888',
                  fontSize: '0.8rem',
                  marginTop: '0.5rem',
                }}>
                  {currentTemplate.info}
                </div>
              )}
            </div>
          )}

          <div className="input-group">
            <label>Syllabus</label>
            <div 
              className={`syllabus-drop-zone ${isDragging ? 'dragging' : ''}`}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => syllabusFileRef.current?.click()}
              style={{
                border: '2px dashed rgba(0, 243, 255, 0.3)',
                borderRadius: '8px',
                padding: '1.5rem',
                textAlign: 'center',
                cursor: 'pointer',
                backgroundColor: isDragging ? 'rgba(0, 243, 255, 0.05)' : 'rgba(0, 0, 0, 0.2)',
                transition: 'all 0.3s ease',
                marginBottom: '1rem',
              }}
            >
              <input
                type="file"
                ref={syllabusFileRef}
                onChange={handleFileSelect}
                accept=".png,.jpg,.jpeg,.bmp,.tiff,.gif,.pdf"
                style={{ display: 'none' }}
              />
              {isExtracting ? (
                <div style={{ color: '#00f3ff' }}>
                  <div className="spinner" style={{ borderTopColor: '#00f3ff', margin: '0 auto 0.5rem' }}></div>
                  Extracting text from image...
                </div>
              ) : syllabusFileName ? (
                <div style={{ color: '#00f3ff' }}>
                  📄 {syllabusFileName}
                  <div style={{ fontSize: '0.8rem', color: '#888', marginTop: '0.5rem' }}>
                    Click to upload a different file or edit text below
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📤</div>
                  <div style={{ color: '#00f3ff', marginBottom: '0.3rem' }}>
                    Drag & Drop Syllabus Image/PDF Here
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#888' }}>
                    or click to browse • Supports PNG, JPG, PDF
                  </div>
                </div>
              )}
            </div>
            <textarea
              placeholder="Paste or edit syllabus text here..."
              className="glass-input"
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              style={{
                minHeight: '150px',
                fontFamily: 'monospace',
                fontSize: '0.9rem',
              }}
            />
          </div>

          <div className="file-drop-zone">
            <div className="input-group">
              <label>PYQs (PDF)</label>
              <input type="file" multiple accept=".pdf" className="glass-input file-input" ref={pyqRef} />
            </div>
            <div className="input-group">
              <label>Reference Pattern (PDF)</label>
              <input type="file" accept=".pdf" className="glass-input file-input" ref={refRef} />
            </div>
          </div>

          <button className="neon-btn huge-btn" onClick={handleAnalyze}>
            Start Designing <span className="arrow">→</span>
          </button>
        </div>
      </div>
    </div>
  );
}

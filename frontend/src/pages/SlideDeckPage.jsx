import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api';

const SlideDeckPage = ({ analysisData: initialData, notebookId, showLoader, hideLoader }) => {
  const { notebookId: urlId } = useParams();
  const navigate = useNavigate();
  const id = notebookId || urlId;

  const [localData, setLocalData] = useState(initialData);
  const [slides, setSlides] = useState([]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [chapter, setChapter] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  // Auto-rehydrate if data is missing on refresh
  useEffect(() => {
    if (!localData && id) {
      const fetchData = async () => {
        try {
          const res = await fetch(`${API_BASE}/notebooks`);
          const notebooks = await res.json();
          const current = notebooks.find(n => n.id === id);
          if (current) setLocalData(current.analysis_data);
        } catch (e) { console.error("Rehydration failed", e); }
      };
      fetchData();
    }
  }, [id, localData]);

  // Suggested chapters from analysis - Enhanced Fallback
  const chapters = localData?.syllabus_chapters || 
                   (localData?.syllabus_topics ? Object.keys(localData.syllabus_topics) : []) ||
                   (localData?.knowledge_graph?.nodes || []).map(n => n.name) || 
                   [];

  const generateSlides = async (selectedChapter) => {
    if (!selectedChapter) return;
    setChapter(selectedChapter);
    setIsGenerating(true);
    showLoader(`Materializing Master Deck for ${selectedChapter}...`);

    try {
      const response = await fetch(`${API_BASE}/generate-slides`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notebook_id: id, chapter_name: selectedChapter }),
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error);
      setSlides(data.slides);
      setCurrentSlide(0);
    } catch (err) {
      alert("Neural Engine Error: " + err.message);
    } finally {
      setIsGenerating(false);
      hideLoader();
    }
  };

  const nextSlide = () => setCurrentSlide((prev) => (prev + 1) % slides.length);
  const prevSlide = () => setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);

  const getSlideContent = (slide) => {
    switch (slide.type) {
      case 'title':
        return (
          <div className="layout-title">
             <h1>{slide.title}</h1>
             <p className="subtitle">{slide.subtitle}</p>
             <div className="title-desc">{slide.content}</div>
          </div>
        );
      default:
        return (
          <div className="layout-presenter">
             <div className="theory-block">
                <h1>{slide.title}</h1>
                <p className="theory-text">{slide.content}</p>
             </div>
             <div className="presenter-sidebar">
                <div className="sidebar-group">
                   <label>Syllabus Mapping</label>
                   <span className="meta-tag">{slide.meta}</span>
                </div>
                {slide.key_definitions && (
                    <div className="sidebar-group">
                        <label>Key Definitions</label>
                        <ul>{slide.key_definitions.map((d, i) => <li key={i}>{d}</li>)}</ul>
                    </div>
                )}
                <div className="sidebar-group">
                    <label>Visual Architecture</label>
                    <p className="vis-desc">{slide.visual_logic}</p>
                </div>
             </div>
          </div>
        );
    }
  };

  return (
    <div className="slide-deck-page">
      <div className="presenter-header glass">
        <div className="header-left">
          <button onClick={() => navigate('/graph')} className="neon-btn compact">Back to Graph</button>
          <div className="deck-title">
             <h2 className="neon-text">Deep Presenter Hub</h2>
             <span className="unit-label">{chapter || 'Active Master Deck'}</span>
          </div>
        </div>
        <div className="chapter-selector">
          <select 
            value={chapter} 
            onChange={(e) => generateSlides(e.target.value)}
            className="neon-select"
            disabled={isGenerating}
          >
            <option value="">Select Chapter / Unit 1</option>
            {chapters.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <button onClick={() => generateSlides(chapter)} className="neon-btn" disabled={!chapter || isGenerating}>
             Materialize Master Deck
          </button>
        </div>
      </div>

      <div className="presentation-workspace">
        {slides.length > 0 ? (
          <div className="presenter-container">
            <div className="presenter-frame">
              {getSlideContent(slides[currentSlide])}
              <div className="speaker-notes-tray">
                 <label>Speaker Notes & Roadmap</label>
                 <p>{slides[currentSlide].speaker_notes || slides[currentSlide].content.substring(0, 200) + '...'}</p>
              </div>
            </div>
            
            <div className="presenter-footer">
               <div className="nav-controls">
                  <button onClick={prevSlide} className="nav-btn small">←</button>
                  <span className="slide-index"> {currentSlide + 1} / {slides.length}</span>
                  <button onClick={nextSlide} className="nav-btn small">→</button>
               </div>
               <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${((currentSlide + 1) / slides.length) * 100}%` }}></div>
               </div>
            </div>
          </div>
        ) : (
          <div className="empty-workspace">
             <div className="placeholder-icon">📚</div>
             <h3>Materialize Your Master Presentation Deck</h3>
             <p>Generate 10-15 Data-Dense Presenter Slides for entire Syllabus Chapters</p>
          </div>
        )}
      </div>

      <style>{`
        .slide-deck-page { min-height: 100vh; background: #000; color: #fff; display: flex; flex-direction: column; }
        .presenter-header { display: flex; justify-content: space-between; align-items: center; padding: 1rem 2.5rem; border-bottom: 1px solid rgba(0,243,255,0.2); }
        .header-left { display: flex; align-items: center; gap: 3rem; }
        .deck-title { display: flex; flex-direction: column; }
        .unit-label { font-size: 0.75rem; color: #00f3ff; text-transform: uppercase; letter-spacing: 2px; font-weight: bold; }
        
        .chapter-selector { display: flex; gap: 1rem; align-items: center; }
        .neon-select { background: rgba(0,255,255,0.05); border: 1px solid rgba(0,243,255,0.4); color: #fff; padding: 8px 16px; border-radius: 6px; outline: none; width: 300px; }
        
        .presentation-workspace { flex: 1; padding: 2.5rem; display: flex; align-items: center; justify-content: center; }
        .presenter-container { width: 100%; max-width: 1350px; height: 100%; display: flex; flex-direction: column; gap: 1.5rem; }
        
        .presenter-frame { 
            aspect-ratio: 16 / 10;
            background: #111;
            border-radius: 20px;
            box-shadow: 0 40px 80px rgba(0,0,0,0.8);
            border: 1px solid rgba(255,255,255,0.05);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            position: relative;
        }

        .layout-title { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 4rem; background: radial-gradient(circle at center, #1a1a1a 0%, #000 100%); }
        .layout-title h1 { font-size: 4.5rem; line-height: 1.1; margin-bottom: 2rem; background: linear-gradient(90deg, #fff, #00f3ff); -webkit-background-clip: text; -webkit-text-fill-color: transparent; font-weight: 800; }
        .subtitle { font-size: 1.8rem; color: #00f3ff; margin-bottom: 3rem; text-transform: uppercase; letter-spacing: 5px; opacity: 0.8; }
        .title-desc { font-size: 1.2rem; color: #888; max-width: 700px; }

        .layout-presenter { flex: 1; display: grid; grid-template-columns: 1fr 350px; }
        .theory-block { padding: 4rem; border-right: 1px solid rgba(255,255,255,0.1); display: flex; flex-direction: column; width: 100%; }
        .theory-block h1 { font-size: 2.5rem; margin-bottom: 2.5rem; border-left: 5px solid #00f3ff; padding-left: 1.5rem; font-weight: 700; color: #fff; }
        .theory-text { font-size: 1.2rem; line-height: 1.8; color: #b0b0b0; text-align: justify; overflow-y: auto; flex: 1; }

        .presenter-sidebar { background: #0a0a0a; padding: 2.5rem; display: flex; flex-direction: column; gap: 2.5rem; overflow-y: auto; }
        .sidebar-group label { display: block; font-size: 0.7rem; color: #00f3ff; text-transform: uppercase; letter-spacing: 2px; font-weight: 800; margin-bottom: 15px; }
        .meta-tag { background: rgba(0,243,255,0.1); color: #00f3ff; padding: 6px 12px; border-radius: 4px; font-size: 0.8rem; font-weight: bold; }
        .sidebar-group ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px; }
        .sidebar-group li { font-size: 0.9rem; color: #ddd; position: relative; padding-left: 20px; }
        .sidebar-group li::before { content: '•'; color: #00f3ff; position: absolute; left: 0; }
        .vis-desc { font-size: 0.85rem; color: #888; font-style: italic; line-height: 1.5; }

        .speaker-notes-tray { height: 100px; background: rgba(0,243,255,0.03); border-top: 1px solid rgba(255,255,255,0.05); padding: 1rem 4rem; display: flex; flex-direction: column; gap: 8px; }
        .speaker-notes-tray label { font-size: 0.65rem; text-transform: uppercase; color: #00f3ff; opacity: 0.6; font-weight: 900; }
        .speaker-notes-tray p { font-size: 0.9rem; margin: 0; opacity: 0.7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        .presenter-footer { display: flex; align-items: center; gap: 2rem; }
        .nav-controls { display: flex; align-items: center; gap: 1.5rem; }
        .nav-btn.small { width: 50px; height: 50px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.2rem; }
        .slide-index { font-family: monospace; font-size: 1.1rem; opacity: 0.5; }
        .progress-track { flex: 1; height: 4px; background: rgba(255,255,255,0.05); border-radius: 2px; overflow: hidden; }
        .progress-fill { height: 100%; background: #00f3ff; box-shadow: 0 0 15px #00f3ff; transition: 0.4s cubic-bezier(0.4, 0, 0.2, 1); }

        .empty-workspace { text-align: center; opacity: 0.6; }
        .placeholder-icon { font-size: 5rem; margin-bottom: 2rem; filter: grayscale(1); }
      `}</style>
    </div>
  );
};

export default SlideDeckPage;

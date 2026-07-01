import { useState, useRef, useEffect } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'https://question-paper-generator-jg4p.onrender.com/api';

export default function StudioPage({ 
  apiKey, 
  analysisData, 
  initialPattern, 
  initialDifficulty = 'medium',
  initialQuestionType = 50,
  onNavigate, 
  showLoader, 
  hideLoader,
  notebookId
}) {
  const [currentPattern, setCurrentPattern] = useState(initialPattern);
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [questionType, setQuestionType] = useState(initialQuestionType);
  const [leftSection, setLeftSection] = useState('pattern');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [activeTab, setActiveTab] = useState('blueprint');
  const [generatedPapers, setGeneratedPapers] = useState([]);
  const [selectedPaperIndex, setSelectedPaperIndex] = useState(0);
  const [previewHtml, setPreviewHtml] = useState('');
  const [headerDetails, setHeaderDetails] = useState('');
  const [pptSlideCount, setPptSlideCount] = useState(8);
  const [pptTitle, setPptTitle] = useState('Knowledge Deck');
  const [pptPreviewData, setPptPreviewData] = useState(null);
  const [generationMode, setGenerationMode] = useState('llm');

  const headerImageRef = useRef(null);
  const chatHistoryRef = useRef(null);
  const chatInputRef = useRef(null);

  // Initialize on mount
  useEffect(() => {
    const initMessages = [];

    initMessages.push({
      sender: 'bot',
      html: `Analysis Complete! I've extracted the topics. You can now:
        <ul><li>Ask to add sections</li><li>Change marks distribution</li><li>Generate the paper</li></ul>`,
    });

    if (!analysisData.paper_pattern) {
      initMessages.push({
        sender: 'bot',
        html: "I analyzed the syllabus but didn't find a reference pattern. I've created a standard template for you.",
      });
    }

    if (analysisData.extracted_header) {
      setHeaderDetails(analysisData.extracted_header);
      initMessages.push({
        sender: 'bot',
        html: "<i>I've extracted the exam header from your PYQ. You can check it in the 'Manual Actions' panel.</i>",
      });
    }

    setChatMessages(initMessages);
  }, [analysisData]);

  // Auto-scroll chat
  useEffect(() => {
    if (chatHistoryRef.current) {
      chatHistoryRef.current.scrollTop = chatHistoryRef.current.scrollHeight;
    }
  }, [chatMessages]);

  useEffect(() => {
    if (leftSection === 'pattern' && chatInputRef.current) {
      chatInputRef.current.focus();
    }
  }, [leftSection]);

  const addMessage = (html, sender) => {
    setChatMessages((prev) => [...prev, { sender, html }]);
  };

  // Chat
  const handleSendMessage = async () => {
    const msg = chatInput.trim();
    if (!msg) return;

    addMessage(msg, 'user');
    setChatInput('');
    addMessage('Thinking...', 'bot');

    try {
      const response = await fetch(`${API_BASE}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: apiKey,
          message: msg,
          context: {
            syllabus_topics: analysisData.syllabus_topics,
            paper_pattern: currentPattern,
          },
        }),
      });
      const data = await response.json();

      // Remove "Thinking..." message
      setChatMessages((prev) => prev.slice(0, -1));

      addMessage(data.reply, 'bot');

      if (data.action === 'update_pattern' && data.data) {
        setCurrentPattern(data.data);
        addMessage("<i>I've updated the pattern blueprint based on your request.</i>", 'bot');
      }
    } catch (err) {
      setChatMessages((prev) => prev.slice(0, -1));
      addMessage('Error: ' + err.message, 'bot');
    }
  };

  // Generate Paper
  const handleGenerate = async () => {
    showLoader('Generating Question Paper...');

    try {
      const response = await fetch(`${API_BASE}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: apiKey,
          allocation: analysisData.default_allocation,
          paper_pattern: currentPattern,
          priority_scores: analysisData.priority_scores,
          difficulty: difficulty,
          question_type: questionType,
          pyq_use_tables: analysisData.pyq_use_tables || false,
          mode: generationMode,
          notebook_id: notebookId,
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      const papers = Array.isArray(data.papers) && data.papers.length > 0
        ? data.papers
        : [{ index: 1, model: 'default', paper_text: data.paper_text }];

      setGeneratedPapers(papers);
      setSelectedPaperIndex(0);
      setActiveTab('preview');

      const initialPaperText = papers[0]?.paper_text || '';

      // Read header image for preview
      const imageFile = headerImageRef.current?.files?.[0];
      if (imageFile) {
        const reader = new FileReader();
        reader.onload = (e) => buildPreviewHtml(initialPaperText, e.target.result);
        reader.readAsDataURL(imageFile);
      } else {
        buildPreviewHtml(initialPaperText, null);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      hideLoader();
    }
  };

  const sanitizePaperText = (rawText) => {
    if (!rawText) return '';

    let cleaned = String(rawText);

    // Remove fenced blocks first.
    cleaned = cleaned.replace(/```json[\s\S]*?```/gi, '');
    cleaned = cleaned.replace(/```[\s\S]*?```/g, '');

    // Remove large JSON blobs with question schema keys.
    cleaned = cleaned.replace(/\{[\s\S]*?"(?:section|subquestions|total_marks|questions|marks_per_question)"[\s\S]*?\}/gi, '');

    // Remove JSON-ish line noise that can leak from some models.
    const filteredLines = cleaned.split('\n').filter((line) => {
      const t = line.trim();
      if (!t) return true;
      if (['{', '}', '[', ']', '},', '],', ',', '"', "'"].includes(t)) return false;
      if (/^"[^"]+"\s*:\s*.*$/.test(t)) return false;
      if (/"?(section|title|total_marks|subquestions|questions|label|marks|has_table|table|subparts)"?\s*:/i.test(t)) return false;
      return true;
    });

    cleaned = filteredLines.join('\n');
    cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
    return cleaned.trim();
  };

  const buildPreviewHtml = (text, imageUrl) => {
    const header = headerDetails || 'COLLEGE OF ENGINEERING\nEXAMINATION - 202X';
    let imageHtml = '';
    if (imageUrl) {
      imageHtml = `<div style="text-align:center; margin-bottom:10px;"><img src="${imageUrl}" style="max-height:80px;"></div>`;
    }
    const headerLines = header.split('\n').map((line) => `<div>${line.toUpperCase()}</div>`).join('');
    
    // Enhanced markdown processing with table support
    let formattedText = sanitizePaperText(text);
    
    // ROBUST TABLE PARSER - Convert markdown tables to HTML tables
    // Match lines that start and end with |
    const lines = formattedText.split('\n');
    let processedLines = [];
    let i = 0;
    
    while (i < lines.length) {
      const line = lines[i];
      
      // Check if this line starts a table (contains | on both ends)
      if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
        // Found potential table start
        const tableLines = [];
        let j = i;
        
        // Collect all consecutive table lines
        while (j < lines.length && lines[j].trim().startsWith('|') && lines[j].trim().endsWith('|')) {
          tableLines.push(lines[j]);
          j++;
        }
        
        // Need at least 3 lines (header, separator, body)
        if (tableLines.length >= 3) {
          const headerRow = tableLines[0];
          const separatorRow = tableLines[1];
          const bodyRows = tableLines.slice(2);
          
          // Check if second row is separator (contains dashes)
          if (separatorRow.includes('-')) {
            // Parse header - compact styling
            const headerCells = headerRow
              .split('|')
              .filter(cell => cell.trim())
              .map(cell => `<th style="border:1px solid #333; padding:6px 10px; background:#e0e0e0; font-weight:bold; text-align:center; font-size:9.5pt; white-space:nowrap;">${cell.trim()}</th>`)
              .join('');
            
            // Parse body rows - compact styling
            const bodyHTML = bodyRows
              .map(row => {
                const cells = row
                  .split('|')
                  .filter(cell => cell.trim())
                  .map(cell => `<td style="border:1px solid #333; padding:6px 10px; text-align:center; font-size:9.5pt;">${cell.trim()}</td>`)
                  .join('');
                return `<tr>${cells}</tr>`;
              })
              .join('');
            
            // Create table HTML - compact horizontal layout
            const tableHTML = `<div style="margin:8px 0; overflow-x:auto;">
              <table style="border-collapse:collapse; border:1px solid #333; width:auto; display:inline-table; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
                <thead><tr>${headerCells}</tr></thead>
                <tbody>${bodyHTML}</tbody>
              </table>
            </div>`;
            
            processedLines.push(tableHTML);
            i = j; // Skip past the table
            continue;
          }
        }
      }
      
      // Not a table, keep the line
      processedLines.push(line);
      i++;
    }
    
    formattedText = processedLines.join('\n');
    
    // Convert ## headers to professional academic style (like printed examination papers)
    formattedText = formattedText.replace(/## (.*?)$/gm, '<div style="margin:15px 0 8px 0; font-weight:bold; font-size:12pt; color:#000; border-bottom:1px solid #000; padding-bottom:5px;">$1</div>');
    
    // Convert **bold** text
    formattedText = formattedText.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
    
    // Convert question parts (a), (b), (i), (ii) to bold and styled
    formattedText = formattedText.replace(/^\((a|b|c|d|i|ii|iii|iv)\)/gm, '<div style="margin-top:10px; margin-bottom:4px;"><b>($1)</b>');
    formattedText = formattedText.replace(/(<div style="margin-top:10px; margin-bottom:4px;"><b>\([a-z]+\)<\/b>.*?)$/gm, '$1</div>');
    
    // Convert numbered lists (1., 2., 3.)
    formattedText = formattedText.replace(/^(\d+\.)(.+)$/gm, '<div style="margin-left:20px; margin-top:3px;">$1$2</div>');
    
    // Indent data lines (lines starting with spaces/tabs)
    formattedText = formattedText.replace(/^    (.+)$/gm, '<div style="margin-left:40px; color:#222; font-size:11pt; line-height:1.4;">$1</div>');
    
    // Convert marks indicators to professional academic style (NO blue colors - just like printed papers)
    formattedText = formattedText.replace(/\((\d+)\s*marks?\)/gi, '<span style="font-weight:600; color:#000;">(&#8202;$1 marks&#8202;)</span>');
    
    // Reduce line breaks - less spacing
    formattedText = formattedText.replace(/\n\n\n+/g, '\n\n');
    formattedText = formattedText.replace(/\n\n/g, '<br>');
    formattedText = formattedText.replace(/\n/g, '<br>');
    
    let html = `
      ${imageHtml}
      <div style="text-align:center; margin-bottom: 2rem; font-weight:bold; font-size:14pt; line-height:1.4">
        ${headerLines}
        <div style="border-bottom: 2px solid #000; margin-top:10px; width:100%"></div>
      </div>
      <div style="font-family: 'Georgia', 'Times New Roman', serif; line-height: 1.6; color:#222; font-size:11pt;">
        ${formattedText}
      </div>
    `;
    
    setPreviewHtml(html);
  };

  const handleSelectPaper = (paperIdx) => {
    setSelectedPaperIndex(paperIdx);
    const paperText = generatedPapers[paperIdx]?.paper_text;
    if (!paperText) return;

    const imageFile = headerImageRef.current?.files?.[0];
    if (imageFile) {
      const reader = new FileReader();
      reader.onload = (e) => buildPreviewHtml(paperText, e.target.result);
      reader.readAsDataURL(imageFile);
    } else {
      buildPreviewHtml(paperText, null);
    }
  };



  // React-based Word Export
  const handleExportWord = () => {
    if (!previewHtml) return;
    const header = headerDetails || 'COLLEGE OF ENGINEERING\nEXAMINATION - 202X';
    
    const content = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head><meta charset='utf-8'><title>Question Paper</title></head>
      <body style="font-family: 'Times New Roman', serif; padding:20px;">
        <div style="text-align:center; font-weight:bold; font-size:16pt; margin-bottom:10px;">
          ${header.replace(/\n/g, '<br>')}
        </div>
        <div style="border-bottom:2px solid black; margin-bottom:20px;"></div>
        <div style="font-size:12pt; line-height:1.5;">
          ${previewHtml}
        </div>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', content], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Question_Paper_${selectedPaperIndex + 1}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // React-based Print/PDF Fallback
  const handlePrintPaper = () => {
    if (!previewHtml) return;
    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
      <html>
        <head>
          <title>Print Question Paper</title>
          <style>
            @media print {
              @page { margin: 2cm; }
              body { font-family: 'Times New Roman', serif; line-height:1.6; color:#000; padding: 0; margin: 0; }
              hr { border: 1px solid #000; }
              table { border-collapse: collapse; width: 100%; margin: 15px 0; }
              th, td { border: 1px solid #000; padding: 10px; text-align: center; font-size: 11pt; }
              .no-print { display: none; }
            }
            body { font-family: 'Times New Roman', serif; line-height:1.6; padding: 2cm; }
            table { border-collapse: collapse; width: 100%; margin: 15px 0; }
            th, td { border: 1px solid #000; padding: 10px; text-align: center; }
          </style>
        </head>
        <body onload="window.print(); window.close();">
          ${previewHtml}
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handlePreviewPptFrames = async () => {
    try {
      showLoader('Generating Web Frames Preview...');

      const response = await fetch(`${API_BASE}/ppt-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysis_data: analysisData,
          slide_count: pptSlideCount,
          title: pptTitle,
        }),
      });

      const data = await response.json();
      hideLoader();

      if (!response.ok) {
        throw new Error(data.error || 'PPT preview generation failed');
      }

      setPptPreviewData(data);
      setActiveTab('ppt-preview');
    } catch (err) {
      hideLoader();
      alert(err.message);
    }
  };

  const topicCount = analysisData.syllabus_topics ? Object.keys(analysisData.syllabus_topics).length : 0;
  const priorityCount = analysisData.priority_scores ? Object.keys(analysisData.priority_scores).length : 0;
  const conceptualPercent = 100 - questionType;
  const applicationPercent = questionType;
  const depthLabel = questionType < 35
    ? 'Concept-first'
    : questionType > 65
      ? 'Application-first'
      : 'Balanced depth';

  return (
    <div className="studio-container">
      {/* LEFT PANEL: Chat & Controls */}
      <aside className="studio-left">
        <div className="studio-header">
          <div className="logo-small">🧠 NeuroGen</div>
          <button
            className="icon-btn"
            onClick={() => {
              if (window.confirm('Exit Studio? All progress will be lost.')) {
                onNavigate('home');
              }
            }}
          >
            🏠
          </button>
        </div>

        <div className="left-panel-tabs" role="tablist" aria-label="Studio Control Sections">
          <button
            type="button"
            className={`left-tab-btn ${leftSection === 'pattern' ? 'active' : ''}`}
            onClick={() => setLeftSection('pattern')}
          >
            Pattern Chatbot
          </button>
          <button
            type="button"
            className={`left-tab-btn ${leftSection === 'advanced' ? 'active' : ''}`}
            onClick={() => setLeftSection('advanced')}
          >
            Advanced Settings
          </button>
          <button
            type="button"
            className={`left-tab-btn ${leftSection === 'ppt' ? 'active' : ''}`}
            onClick={() => setLeftSection('ppt')}
          >
            PPT Generator
          </button>
          <button
            type="button"
            style={{ 
              background: 'linear-gradient(45deg, #3182bd, #756bb1)', 
              color: 'white', 
              fontWeight: 'bold',
              marginTop: '10px'
            }}
            className="left-tab-btn"
            onClick={() => onNavigate('graph')}
          >
            ✧ 3D Knowledge Sync
          </button>
        </div>

        {leftSection === 'pattern' && (
          <div className="chat-interface">
            <div className="chat-history" ref={chatHistoryRef}>
              {chatMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`chat-msg ${msg.sender}`}
                  dangerouslySetInnerHTML={{ __html: msg.html }}
                />
              ))}
            </div>
            <div className="chat-input-wrapper">
              <input
                ref={chatInputRef}
                type="text"
                placeholder="Type pattern instructions..."
                className="glass-input"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleSendMessage(); }}
              />
              <button className="send-btn" onClick={handleSendMessage}>➤</button>
            </div>
          </div>
        )}

        {leftSection === 'advanced' && (
          <div className="manual-controls advanced-panel">
            <div className="control-heading">Paper Controls</div>

            <div className="input-group">
              <label>Exam Header Details</label>
              <textarea
                placeholder="e.g. ABC College, Mid Term 2025, CS Dept"
                className="glass-input compact"
                rows="3"
                value={headerDetails}
                onChange={(e) => setHeaderDetails(e.target.value)}
              />
            </div>
            <div className="input-group">
              <label>Header Logo / Image</label>
              <input type="file" accept="image/*" className="glass-input compact" ref={headerImageRef} />
            </div>

            <div className="input-group">
              <label>Generation Mode (Experimental)</label>
              <div className="difficulty-selector">
                <button
                  type="button"
                  className={`difficulty-btn ${generationMode === 'llm' ? 'active' : ''}`}
                  onClick={() => setGenerationMode('llm')}
                  title="Uses Groq Llama 4 for and Llama 3 for creative paper synthesis"
                >
                  🚀 LLM Cloud
                </button>
                <button
                  type="button"
                  className={`difficulty-btn ${generationMode === 'local_nlp' ? 'active' : ''}`}
                  onClick={() => setGenerationMode('local_nlp')}
                  title="Uses the 3D Knowledge Graph and Local Retrieval (0 Cost, Instant)"
                >
                  🧩 Local NLP
                </button>
              </div>
            </div>

            <div className="input-group">
              <label>Difficulty Level</label>
              <div className="difficulty-selector">
                <button
                  type="button"
                  className={`difficulty-btn ${difficulty === 'easy' ? 'active' : ''}`}
                  onClick={() => setDifficulty('easy')}
                >
                  Easy
                </button>
                <button
                  type="button"
                  className={`difficulty-btn ${difficulty === 'medium' ? 'active' : ''}`}
                  onClick={() => setDifficulty('medium')}
                >
                  Medium
                </button>
                <button
                  type="button"
                  className={`difficulty-btn ${difficulty === 'hard' ? 'active' : ''}`}
                  onClick={() => setDifficulty('hard')}
                >
                  Hard
                </button>
              </div>
            </div>

            <div className="input-group">
              <label>Concept vs Application Depth</label>
              <div className="depth-headline">{depthLabel}</div>
              <input
                type="range"
                min="0"
                max="100"
                value={questionType}
                onChange={(e) => setQuestionType(parseInt(e.target.value))}
                className="question-type-slider"
                style={{
                  background: `linear-gradient(to right, #22d3ee 0%, #22d3ee ${questionType}%, rgba(255,255,255,0.12) ${questionType}%)`
                }}
              />
              <div className="depth-scale">
                <span>Conceptual {conceptualPercent}%</span>
                <span>Application {applicationPercent}%</span>
              </div>
            </div>

            <div className="advanced-generate-bar">
              <button className="neon-btn full-width" onClick={handleGenerate}>
                Generate Question Paper
              </button>
            </div>
          </div>
        )}

        {leftSection === 'ppt' && (
          <div className="manual-controls advanced-panel">
            <div className="control-heading">PPT Controls</div>

            <div className="input-group">
              <label>PPT Deck Title</label>
              <input
                type="text"
                className="glass-input compact"
                value={pptTitle}
                onChange={(e) => setPptTitle(e.target.value)}
                placeholder="Knowledge Deck"
              />
            </div>

            <div className="input-group">
              <label>PPT Slide Count (3 - 25)</label>
              <input
                type="number"
                className="glass-input compact"
                value={pptSlideCount}
                min="3"
                max="25"
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (Number.isNaN(next)) return;
                  setPptSlideCount(Math.min(25, Math.max(3, next)));
                }}
              />
            </div>

            <div className="input-group">
              <label>Knowledge Web Frames</label>
              <div className="depth-scale">
                <span>Auto-generated links per topic</span>
                <span>Wikipedia / Google / YouTube</span>
              </div>
            </div>

            <div className="advanced-generate-bar" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button className="neon-btn full-width ppt-btn" onClick={handlePreviewPptFrames}>
                Preview Web Frames
              </button>
              <button 
                className="neon-btn full-width" 
                style={{ background: 'linear-gradient(45deg, #00f3ff, #0077ff)', color: '#000', fontWeight: 'bold' }}
                onClick={() => onNavigate(`slides/${notebookId}`)}
              >
                📺 ENTER DEEP PRESENTER HUB
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* RIGHT PANEL: Visualization & Preview */}
      <main className="studio-right">
        {/* Tabs */}
        <div className="studio-tabs">
          <button
            className={`tab-btn ${activeTab === 'blueprint' ? 'active' : ''}`}
            onClick={() => setActiveTab('blueprint')}
          >
            📐 Pattern Blueprint
          </button>
          <button
            className={`tab-btn ${activeTab === 'preview' ? 'active' : ''}`}
            onClick={() => setActiveTab('preview')}
          >
            📄 Paper Preview
          </button>
          <button
            className={`tab-btn ${activeTab === 'ppt-preview' ? 'active' : ''}`}
            onClick={() => setActiveTab('ppt-preview')}
          >
            🧩 PPT Frames
          </button>
        </div>

        {/* Blueprint View */}
        <div className={`view-panel ${activeTab === 'blueprint' ? 'active' : ''}`}>
          <div className="blueprint-canvas">
            <div className="stats-bar">
              <div className="stat-item">Topics: <span>{topicCount}</span></div>
              <div className="stat-item">Priorities: <span>{priorityCount}</span></div>
            </div>
            
            {/* ANALYSIS DATA DISPLAY */}
            <div className="analysis-sections">
              
              {/* Syllabus Topics */}
              {analysisData.syllabus_topics && Object.keys(analysisData.syllabus_topics).length > 0 && (
                <div className="analysis-card">
                  <div className="analysis-header">📚 Syllabus Topics & Weights</div>
                  <div className="analysis-grid">
                    {Object.entries(analysisData.syllabus_topics).map(([topic, weight]) => (
                      <div className="analysis-item" key={topic}>
                        <span className="topic-name">{topic}</span>
                        <span className="topic-weight">{weight}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Priority Scores */}
              {analysisData.priority_scores && Object.keys(analysisData.priority_scores).length > 0 && (
                <div className="analysis-card">
                  <div className="analysis-header">⭐ Priority Scores (Importance)</div>
                  <div className="analysis-grid">
                    {Object.entries(analysisData.priority_scores)
                      .sort((a, b) => b[1] - a[1])
                      .map(([topic, score]) => (
                        <div className="analysis-item" key={topic}>
                          <span className="topic-name">{topic}</span>
                          <div className="priority-bar-container">
                            <div 
                              className="priority-bar" 
                              style={{ 
                                width: `${score * 100}%`,
                                backgroundColor: score >= 0.8 ? '#00ff88' : score >= 0.6 ? '#4a90e2' : '#888'
                              }}
                            ></div>
                            <span className="priority-value">{score.toFixed(2)}</span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Frequency Analysis */}
              {analysisData.frequency && Object.keys(analysisData.frequency).length > 0 && (
                <div className="analysis-card">
                  <div className="analysis-header">🔢 Topic Frequency (Past Papers)</div>
                  <div className="analysis-grid">
                    {Object.entries(analysisData.frequency)
                      .sort((a, b) => b[1] - a[1])
                      .map(([topic, freq]) => (
                        <div className="analysis-item" key={topic}>
                          <span className="topic-name">{topic}</span>
                          <span className="frequency-badge">{freq}x</span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Default Allocation */}
              {analysisData.default_allocation && Object.keys(analysisData.default_allocation).length > 0 && (
                <div className="analysis-card">
                  <div className="analysis-header">📊 Question Allocation (Recommended)</div>
                  <div className="analysis-grid">
                    {Object.entries(analysisData.default_allocation).map(([topic, count]) => (
                      <div className="analysis-item" key={topic}>
                        <span className="topic-name">{topic}</span>
                        <span className="allocation-badge">{count} Q{count !== 1 ? 's' : ''}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* PATTERN BLUEPRINT */}
            <div className="pattern-section">
              <div className="section-title">📐 Question Paper Pattern</div>
              <div className="pattern-grid">
                {currentPattern ? (
                  Object.entries(currentPattern).map(([sectionName, details]) => {
                    const totalMarks = details.marks_per_question * details.questions_to_attempt;
                    return (
                      <div className="pattern-card" key={sectionName}>
                        <div className="card-header">{sectionName}</div>
                        <div className="card-meta">{details.description}</div>
                        <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                          <span className="card-tag">Marks/Q: {details.marks_per_question}</span>
                          <span className="card-tag">Total Qs: {details.total_questions}</span>
                          <span className="card-tag">Attempt: {details.questions_to_attempt}</span>
                          <span className="card-tag" style={{ borderColor: 'var(--neon-purple)', color: 'var(--neon-purple)' }}>
                            Total: {totalMarks}
                          </span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="empty-state">
                    No pattern defined yet. Ask AI to "Create a standard pattern".
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Preview View */}
        <div className={`view-panel ${activeTab === 'preview' ? 'active' : ''}`}>
          {generatedPapers.length > 0 && (
            <div className="paper-selector-bar">
              {generatedPapers.map((paper, idx) => (
                <button
                  key={`${paper.model}-${idx}`}
                  type="button"
                  className={`paper-select-btn ${selectedPaperIndex === idx ? 'active' : ''}`}
                  onClick={() => handleSelectPaper(idx)}
                  title={paper.model}
                >
                  Paper {idx + 1}
                </button>
              ))}
              <span className="paper-model-chip">
                {generatedPapers[selectedPaperIndex]?.model || ''}
              </span>
            </div>
          )}

          <div className="paper-stage">
            <div 
              className="a4-page" 
              contentEditable={true}
              suppressContentEditableWarning={true}
              dangerouslySetInnerHTML={{ __html: previewHtml }} 
            />
          </div>
          <div className="preview-actions" style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '20px' }}>
            <button className="neon-btn" onClick={handleExportWord} style={{ borderColor: 'var(--neon-blue)', color: 'var(--neon-blue)' }}>
              Export to Word
            </button>
            <button className="neon-btn" onClick={handlePrintPaper} style={{ borderColor: 'var(--neon-purple)', color: 'var(--neon-purple)' }}>
              Print / Save as PDF
            </button>
          </div>
        </div>

        <div className={`view-panel ${activeTab === 'ppt-preview' ? 'active' : ''}`}>
          <div className="ppt-preview-wrap">
            <div className="ppt-preview-header">
              <div>
                <h3>{pptPreviewData?.title || 'PPT Frames Preview'}</h3>
                <p>
                  {pptPreviewData?.summary?.note || 'Generate small topic-wise web frames based on your analysis.'}
                </p>
              </div>
              <div className="ppt-preview-meta">
                <span>Frames: {pptPreviewData?.summary?.total_frames || 0}</span>
                <span>Topics: {pptPreviewData?.summary?.source_topics || 0}</span>
              </div>
            </div>

            {!pptPreviewData?.frames?.length && (
              <div className="ppt-empty-state">
                No preview generated yet. Open <b>PPT Generator</b> and click <b>Preview Web Frames</b>.
              </div>
            )}

            {!!pptPreviewData?.frames?.length && (
              <div className="ppt-frames-grid">
                {pptPreviewData.frames.map((frame) => (
                  <article className="ppt-frame-card" key={frame.id}>
                    <div className="ppt-frame-title">{frame.frame_title}</div>
                    <div className="ppt-frame-search">Search focus: {frame.search_query}</div>

                    <div className="ppt-insight-list">
                      {frame.insights.map((insight, index) => (
                        <div className="ppt-insight-item" key={`${frame.id}-insight-${index}`}>
                          {insight}
                        </div>
                      ))}
                    </div>

                    <div className="ppt-webframes-row">
                      {frame.web_frames.map((wf, index) => (
                        <a
                          key={`${frame.id}-web-${index}`}
                          href={wf.url}
                          target="_blank"
                          rel="noreferrer"
                          className="ppt-webframe-mini"
                        >
                          <div className="mini-head">{wf.label}</div>
                          <div className="mini-body">{wf.purpose}</div>
                          <div className="mini-link">Open source</div>
                        </a>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

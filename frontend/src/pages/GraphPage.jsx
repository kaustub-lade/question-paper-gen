import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import KnowledgeGraph3D from '../components/KnowledgeGraph3D';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'https://question-paper-generator-jg4p.onrender.com/api';

export default function GraphPage({ analysisData, notebookId, showLoader, hideLoader }) {
  const [graphData, setGraphData] = useState(null);
  const [error, setError] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [classroomSimActive, setClassroomSimActive] = useState(false);
  const [masteryData, setMasteryData] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [simPath, setSimPath] = useState([]);
  const [strategyName, setStrategyName] = useState("Standard Bloom Path");
  const navigate = useNavigate();

  const BLOOM_ORDER = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'];

  useEffect(() => {
    if (!analysisData || !analysisData.syllabus_text) {
      setError("No syllabus data found. Please upload a syllabus first.");
      return;
    }

    const fetchGraph = async (force = false) => {
      showLoader(force ? 'Re-analyzing Syllabus (Force Regen)...' : 'Generating 3D Knowledge Graph...');
      try {
        const response = await fetch(`${API_BASE}/knowledge-graph`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            syllabus_text: analysisData.syllabus_text,
            notebook_id: notebookId,
            force: force
          }),
        });
        const data = await response.json();
        if (data.error) throw new Error(data.error);
        setGraphData(data);
      } catch (err) {
        setError(err.message);
      } finally {
        hideLoader();
      }
    };

    fetchGraph();
  }, [analysisData]);

  const handleRegenerateGraph = () => {
    if (window.confirm("This will re-run the AI analysis and might take a few moments. Proceed?")) {
      // We need to re-trigger the data fetch. 
      // Instead of relying purely on useEffect [analysisData], we call fetchGraph directly.
      const fetchGraphManual = async (force = true) => {
        showLoader('Re-materializing 3D Knowledge Graph...');
        try {
          const response = await fetch(`${API_BASE}/knowledge-graph`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              syllabus_text: analysisData.syllabus_text,
              notebook_id: notebookId,
              force: true
            }),
          });
          const data = await response.json();
          if (data.error) throw new Error(data.error);
          setGraphData(data);
          // Stop any active simulations
          setIsSimulating(false);
          setActiveIndex(-1);
        } catch (err) {
          setError(err.message);
        } finally {
          hideLoader();
        }
      };
      fetchGraphManual();
    }
  };

  // Simulation Logic
  useEffect(() => {
    let timer;
    if (isSimulating && activeIndex < simPath.length - 1) {
      timer = setTimeout(() => {
        setActiveIndex(prev => prev + 1);
      }, 3000); // 3 seconds per topic
    }
    return () => clearTimeout(timer);
  }, [isSimulating, activeIndex, simPath]);

  const startSimulation = () => {
    if (!graphData) return;
    const sortedPath = [...graphData.nodes].sort((a, b) => {
      const idxA = BLOOM_ORDER.indexOf(a.bloom);
      const idxB = BLOOM_ORDER.indexOf(b.bloom);
      return idxA - idxB;
    });
    setSimPath(sortedPath);
    setStrategyName("Standard Bloom Path");
    setActiveIndex(0);
    setIsSimulating(true);
    setClassroomSimActive(false);
  };

  const startClassroomSimulation = async () => {
    if (!graphData || !notebookId) return;
    
    showLoader('Initializing AI Student Agents...');
    try {
      const response = await fetch(`${API_BASE}/simulate-classroom`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notebook_id: notebookId }),
      });
      const res = await response.json();
      
      if (res.error) throw new Error(res.error);

      // Map topic names back to node objects
      const nodeMap = Object.fromEntries(graphData.nodes.map(n => [n.name, n]));
      const optimizedPath = res.best_sequence.map(name => nodeMap[name]).filter(n => !!n);

      setSimPath(optimizedPath);
      setMasteryData(res.mastery_timeline);
      setStrategyName(res.strategy_name);
      setActiveIndex(0);
      setIsSimulating(true);
      setClassroomSimActive(true);
    } catch (err) {
      alert(err.message);
    } finally {
      hideLoader();
    }
  };

  const renderSessionPlanHtml = () => {
    const college = analysisData?.college_name || 'COLLEGE OF ENGINEERING';
    const nodeMap = graphData?.nodes ? Object.fromEntries(graphData.nodes.map(n => [n.name, n])) : {};
    
    // Clean Data Function
    const clean = (val, fallback) => (val === null || val === undefined || val === 0 || val === '0.00') ? fallback : val;

    let itemsHtml = simPath.map((node, i) => {
        const info = nodeMap[node.name] || {};
        const bloom = info.bloom || 'Understand';
        const priority = clean(analysisData?.priority_scores?.[node.name], 'Standard');
        const freq = clean(analysisData?.frequency?.[node.name], 'Theoretical Foundation');
        const allocation = clean(analysisData?.default_allocation?.[node.name], 'Comprehensive Study');

        return `
            <div class="session-block">
                <div class="session-header">Session ${i + 1}: ${node.name}</div>
                <div class="session-meta">
                    <div class="meta-item"><b>Cognitive Level:</b> ${bloom}</div>
                    <div class="meta-item"><b>Sequence:</b> ${i + 1} / ${simPath.length}</div>
                    <div class="meta-item"><b>Exam Priority:</b> ${typeof priority === 'number' ? priority.toFixed(2) : priority}</div>
                    <div class="meta-item"><b>PYQ Frequency:</b> ${typeof freq === 'number' ? `Analyzed in ${freq} papers` : freq}</div>
                </div>
                <div class="session-body">
                    <p><b>Learning Objective:</b> Target <i>${bloom.toUpperCase()}</i> phase mastery through direct conceptual mapping and practical context.</p>
                    <p><b>Teaching Strategy:</b> Deliver specialized instruction for ${node.name}. ${typeof allocation === 'number' ? `Focus on solving at least ${allocation} practice items.` : allocation}</p>
                    <p class="ref-link"><b>Reference:</b> https://www.google.com/search?q=${encodeURIComponent(node.name)}+lecture</p>
                </div>
            </div>
        `;
    }).join('');

    const roadmapRows = simPath.map((node, i) => {
        const info = nodeMap[node.name] || {};
        return `<tr><td>${i+1}</td><td>${node.name}</td><td>${info.bloom || 'Understand'}</td></tr>`;
    }).join('');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Session Plan - ${college}</title>
        <style>
            @media print {
                @page { size: A4; margin: 2cm; }
                body { font-family: 'Times New Roman', serif; color: #000; line-height: 1.5; padding: 0; }
                .no-print { display: none; }
            }
            body { font-family: 'Times New Roman', serif; padding: 2cm; background: #fff; color: #333; }
            .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 15px; margin-bottom: 30px; }
            .header h1 { margin: 0; font-size: 20pt; text-transform: uppercase; }
            .header h2 { margin: 5px 0 0; font-size: 14pt; color: #555; }
            .strategy-banner { 
                background: #f0f7ff; 
                border: 1px solid #4a90e2; 
                padding: 10px; 
                margin-bottom: 20px; 
                font-size: 10pt;
                border-radius: 4px;
            }
            
            table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
            th, td { border: 1px solid #ddd; padding: 10px; text-align: left; font-size: 11pt; }
            th { background: #f4f4f4; font-weight: bold; }
            
            .session-block { margin-bottom: 25px; page-break-inside: avoid; border-left: 4px solid #4a90e2; padding-left: 15px; }
            .session-header { font-size: 14pt; font-weight: bold; color: #2c3e50; margin-bottom: 10px; }
            .session-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; font-size: 10.5pt; }
            .meta-item { border-bottom: 1px solid #eee; padding: 3px 0; }
            .session-body { font-size: 11pt; text-align: justify; }
            .ref-link { color: #4a90e2; font-size: 9pt; margin-top: 5px; word-break: break-all; }
            
            .page-break { page-break-before: always; }
        </style>
      </head>
      <body>
        <div class="header">
            <h1>${college}</h1>
            <h2>AI-SIMULATED TEACHING SESSION PLAN</h2>
        </div>

        <div class="strategy-banner">
            <b>Optimization Strategy:</b> ${strategyName} <br/>
            <b>Simulation Mode:</b> ${classroomSimActive ? 'Multi-Agent Neural Classroom' : 'Standard Cognitive Walk'}
        </div>
        
        <p>This curriculum roadmap includes <b>${simPath.length}</b> sessions optimized for cognitive growth and student retention, verified through AI classroom simulations.</p>
        
        <table>
            <thead><tr><th>#</th><th>Topic</th><th>Bloom Level</th></tr></thead>
            <tbody>${roadmapRows}</tbody>
        </table>
        
        <div class="page-break"></div>
        
        ${itemsHtml}
        
        <div style="margin-top: 50px; border-top: 1px solid #eee; padding-top: 10px; font-size: 9pt; color: #888; text-align: center;">
            Generated by Neuro-Sync AI Curriculum Simulator
        </div>
      </body>
      </html>
    `;
  };

  const handleExportCurriculum = () => {
    if (!simPath.length || !notebookId) return;
    
    // Instead of fetch, we render and print locally
    const htmlContent = renderSessionPlanHtml();
    const printWindow = window.open('', '_blank');
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    
    // Tiny delay to ensure styles load for some browsers
    setTimeout(() => {
        printWindow.focus();
        // printWindow.print();
        // Note: keeping window open so they can use "Save as PDF" correctly
    }, 500);
  };

  return (
    <div className="graph-container">
      {/* 3D Graph Component */}
      {graphData && (
        <div style={{ position: 'absolute', inset: 0 }}>
          <KnowledgeGraph3D 
            data={graphData} 
            simulationActive={isSimulating}
            activeNodeIndex={activeIndex}
            classroomSimActive={classroomSimActive}
            masteryData={masteryData}
          />
        </div>
      )}

      {/* Overlay UI */}
      <div className="graph-overlay">
        <button 
          onClick={() => navigate('/studio')}
          className="graph-back-btn"
        >
          <span>←</span> Back to Studio
        </button>

        <div className="graph-info-card">
          <h1 className="graph-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            Neuro-Sync Graph
            <button 
              onClick={handleRegenerateGraph}
              className="neon-btn compact"
              style={{ fontSize: '0.8rem', padding: '5px 10px', background: 'rgba(0, 243, 255, 0.1)' }}
              title="Regenerate Knowledge Graph (Force AI Re-analysis)"
            >
              🔄
            </button>
          </h1>
          <p className="graph-subtitle">
            BloomBERT AI classification of your syllabus. Orbit to explore connections.
          </p>
          
          <div className="bloom-legend">
            {BLOOM_ORDER.map((level, i) => {
              const colors = ['#3182bd', '#31a354', '#fdd0a2', '#fb6a4a', '#de2d26', '#756bb1'];
              return (
                <div className="legend-item" key={level}>
                  <span className="legend-dot" style={{ backgroundColor: colors[i] }}></span> {level}
                </div>
              );
            })}
          </div>
        </div>

        {/* SIMULATION CARD */}
        <div className="graph-info-card simulation-panel" style={{ minWidth: '300px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ color: 'var(--neon-cyan)', margin: 0, fontSize: '1rem' }}>Simulation Engine</h3>
                <button 
                  onClick={() => navigate(`/slides/${notebookId}`)} 
                  className="neon-btn compact"
                  style={{ padding: '2px 8px', fontSize: '0.6rem', background: 'rgba(0, 243, 255, 0.1)', border: '1px solid var(--neon-cyan)', color: 'var(--neon-cyan)' }}
                >
                  📺 ENTER DEEP PRESENTER HUB
                </button>
            </div>
            {isSimulating && (
                <span style={{ fontSize: '0.65rem', color: '#ffcc00', border: '1px solid #ffcc00', padding: '2px 6px', borderRadius: '4px', textTransform: 'uppercase', fontWeight: 'bold' }}>
                    {classroomSimActive ? 'Multi-Agent' : 'Solo-Path'}
                </span>
            )}
          </div>

          {isSimulating ? (
            <div className="sim-status">
              <p style={{ fontSize: '0.75rem', opacity: 0.6, marginBottom: '0.4rem' }}>
                Optimum Strategy: <b style={{ color: '#fff' }}>{strategyName}</b>
              </p>
              <p style={{ fontSize: '0.9rem', marginBottom: '1.2rem', fontWeight: '500' }}>
                {classroomSimActive ? 'Class Learning:' : 'Agent Learning:'} <b style={{ color: classroomSimActive ? '#00ff00' : '#00f3ff' }}>{simPath[activeIndex]?.name}</b>
              </p>
              
              {classroomSimActive && masteryData[activeIndex] && (
                <div style={{ marginBottom: '1.2rem', padding: '10px', background: 'rgba(0,255,0,0.05)', borderRadius: '8px', border: '1px solid rgba(0,255,0,0.1)' }}>
                   <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '5px' }}>
                     <span style={{ opacity: 0.8 }}>Aggregate Class Mastery</span>
                     <span style={{ color: '#00ff00', fontWeight: 'bold' }}>{(masteryData[activeIndex].average_mastery * 100).toFixed(0)}%</span>
                   </div>
                   <div className="sim-progress-bar" style={{ height: '4px', background: 'rgba(255,255,255,0.05)' }}>
                      <div 
                        className="sim-progress-fill" 
                        style={{ width: `${masteryData[activeIndex].average_mastery * 100}%`, background: 'linear-gradient(90deg, #00ff00, #aaff00)' }}
                      ></div>
                   </div>
                   {masteryData[activeIndex].struggling_students > 0 && (
                       <p style={{ fontSize: '0.65rem', color: '#ff6b6b', marginTop: '6px', margin: '4px 0 0' }}>
                           ⚠️ {masteryData[activeIndex].struggling_students} students require intervention
                       </p>
                   )}
                </div>
              )}

              <div className="sim-progress-bar" style={{ background: 'rgba(255,255,255,0.1)' }}>
                <div 
                  className="sim-progress-fill" 
                  style={{ width: `${((activeIndex + 1) / simPath.length) * 100}%` }}
                ></div>
              </div>
              <p style={{ fontSize: '0.75rem', opacity: 0.6, marginTop: '8px' }}>
                Topic {activeIndex + 1} of {simPath.length} Sequence
              </p>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '1.5rem' }}>
                 <div style={{ display: 'flex', gap: '10px' }}>
                    <button onClick={() => setIsSimulating(false)} className="neon-btn compact">Pause</button>
                    <button onClick={handleExportCurriculum} className="neon-btn compact secondary">Export Session Plan</button>
                 </div>
              </div>
            </div>
          ) : (
            <div>
              <p style={{ fontSize: '0.8rem', marginBottom: '1.2rem', opacity: 0.8, lineHeight: '1.4' }}>
                Run an AI simulation to determine the optimal teaching path based on cognitive complexity and student retention.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <button onClick={startSimulation} className="neon-btn full-width compact">
                    Standard Bloom Path
                </button>
                <button 
                  onClick={startClassroomSimulation} 
                  className="neon-btn full-width compact" 
                  style={{ borderColor: '#00ff00', color: '#00ff00', background: 'rgba(0,255,0,0.02)' }}
                >
                    Neural Classroom (Multi-Agent)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="graph-error-overlay">
          <div className="graph-error-card">
            <h2 style={{ color: '#ff6f8f', fontSize: '1.5rem', marginBottom: '1rem' }}>Neuro-Sync Interrupted</h2>
            <p style={{ color: 'white', opacity: 0.8, marginBottom: '1.5rem' }}>{error}</p>
            <button 
              onClick={() => navigate('/upload')}
              className="neon-btn"
              style={{ width: '100%' }}
            >
              Restart Analysis
            </button>
          </div>
        </div>
      )}

      <div className="graph-footer-note">
        Powered by Llama 4 Scout MoE Architecture
      </div>
    </div>
  );
}

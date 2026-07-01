import { useState, useEffect } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

export default function NotebooksPage({ onSelectNotebook, onNewAnalysis, onLogout }) {
  const [notebooks, setNotebooks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadNotebooks();
  }, []);

  const loadNotebooks = async () => {
    try {
      const response = await fetch(`${API_BASE}/notebooks`);
      const data = await response.json();
      setNotebooks(data.notebooks || []);
    } catch (err) {
      console.error('Error loading notebooks:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (notebookId) => {
    if (!confirm('Delete this analysis?')) return;

    try {
      await fetch(`${API_BASE}/notebooks/${notebookId}`, { method: 'DELETE' });
      loadNotebooks();
    } catch (err) {
      alert('Error deleting notebook: ' + err.message);
    }
  };

  const formatDate = (timestamp) => {
    return new Date(timestamp).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="notebooks-container">
      <div className="notebooks-header">
        <div>
          <h1 className="logo-large">🧠 NeuroGen</h1>
          <p className="subtitle">Your Saved Analyses</p>
        </div>
        <div className="header-actions">
          <button className="neon-btn" onClick={onNewAnalysis}>
            + New Analysis
          </button>
          <button className="icon-btn" onClick={onLogout} title="Logout">
            🚪
          </button>
        </div>
      </div>

      {loading ? (
        <div className="loading-state">Loading your notebooks...</div>
      ) : notebooks.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📚</div>
          <h2>No Analyses Yet</h2>
          <p>Upload a syllabus to create your first analysis</p>
          <button className="neon-btn" onClick={onNewAnalysis}>
            Get Started
          </button>
        </div>
      ) : (
        <div className="notebooks-grid">
          {notebooks.map((notebook) => (
            <div key={notebook.id} className="notebook-card">
              <div className="notebook-header">
                <div className="notebook-icon">📄</div>
                <div className="notebook-info">
                  <h3 className="notebook-title">{notebook.title}</h3>
                  <p className="notebook-date">{formatDate(notebook.created_at)}</p>
                </div>
              </div>

              <div className="notebook-stats">
                <div className="stat-badge">
                  <span className="stat-label">Topics:</span>
                  <span className="stat-value">{notebook.topic_count || 0}</span>
                </div>
                <div className="stat-badge">
                  <span className="stat-label">PYQs:</span>
                  <span className="stat-value">{notebook.pyq_count || 0}</span>
                </div>
              </div>

              <div className="notebook-preview">
                {notebook.topics && notebook.topics.length > 0 ? (
                  <div className="topics-preview">
                    {notebook.topics.slice(0, 3).map((topic, idx) => (
                      <span key={idx} className="topic-tag">{topic}</span>
                    ))}
                    {notebook.topics.length > 3 && (
                      <span className="topic-tag">+{notebook.topics.length - 3} more</span>
                    )}
                  </div>
                ) : (
                  <p className="no-topics">No topics extracted</p>
                )}
              </div>

              <div className="notebook-actions">
                <button 
                  className="action-btn primary"
                  onClick={() => onSelectNotebook(notebook)}
                >
                  Open
                </button>
                <button 
                  className="action-btn danger"
                  onClick={() => handleDelete(notebook.id)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

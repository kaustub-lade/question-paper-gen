import { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import BackgroundCanvas from './components/BackgroundCanvas';
import Loader from './components/Loader';
import Navbar from './components/Navbar';
import LoginPage from './pages/LoginPage';
import NotebooksPage from './pages/NotebooksPage';
import HomePage from './pages/HomePage';
import AboutPage from './pages/AboutPage';
import UploadPage from './pages/UploadPage';
import StudioPage from './pages/StudioPage';
import GraphPage from './pages/GraphPage';

import ClassroomPage from './pages/ClassroomPage';
import SlideDeckPage from './pages/SlideDeckPage';

function ProtectedRoute({ isAuthenticated, children }) {
  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => localStorage.getItem('isAuthenticated') === 'true'
  );
  const [loaderVisible, setLoaderVisible] = useState(false);
  const [loaderText, setLoaderText] = useState('Processing...');

  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem('apiKey') || null
  );
  const [analysisData, setAnalysisData] = useState(
    () => {
      const data = localStorage.getItem('analysisData');
      return data ? JSON.parse(data) : null;
    }
  );
  const [currentPattern, setCurrentPattern] = useState(
    () => {
      const data = localStorage.getItem('currentPattern');
      return data ? JSON.parse(data) : null;
    }
  );
  const [currentNotebookId, setCurrentNotebookId] = useState(
    () => localStorage.getItem('currentNotebookId') || null
  );
  const [difficulty, setDifficulty] = useState(
    () => localStorage.getItem('difficulty') || 'medium'
  );
  const [questionType, setQuestionType] = useState(
    () => parseInt(localStorage.getItem('questionType') || '50')
  );

  // Sync state to localStorage
  useEffect(() => {
    if (apiKey) localStorage.setItem('apiKey', apiKey);
    else localStorage.removeItem('apiKey');
  }, [apiKey]);

  useEffect(() => {
    if (analysisData) localStorage.setItem('analysisData', JSON.stringify(analysisData));
    else localStorage.removeItem('analysisData');
  }, [analysisData]);

  useEffect(() => {
    if (currentPattern) localStorage.setItem('currentPattern', JSON.stringify(currentPattern));
    else localStorage.removeItem('currentPattern');
  }, [currentPattern]);

  useEffect(() => {
    if (currentNotebookId) localStorage.setItem('currentNotebookId', currentNotebookId);
    else localStorage.removeItem('currentNotebookId');
  }, [currentNotebookId]);

  useEffect(() => {
    localStorage.setItem('difficulty', difficulty);
  }, [difficulty]);

  useEffect(() => {
    localStorage.setItem('questionType', questionType.toString());
  }, [questionType]);

  const navigate = useNavigate();

  const showLoader = (text) => { setLoaderText(text); setLoaderVisible(true); };
  const hideLoader = () => setLoaderVisible(false);

  const handleLogin = () => {
    setIsAuthenticated(true);
    navigate('/home');
  };

  const handleLogout = () => {
    localStorage.clear(); // Clear all state on logout
    setIsAuthenticated(false);
    navigate('/login');
  };

  const handleSelectNotebook = (notebook) => {
    setApiKey(notebook.api_key);
    setAnalysisData(notebook.analysis_data);
    setCurrentPattern(notebook.pattern);
    setCurrentNotebookId(notebook.id);
    setDifficulty(notebook.difficulty || 'medium');
    setQuestionType(notebook.question_type || 50);
    navigate('/studio');
  };

  const handleNewAnalysis = () => {
    setCurrentNotebookId(null);
    setDifficulty('medium');
    setQuestionType(50);
    navigate('/upload');
  };

  const handleAnalysisComplete = ({ apiKey: key, analysisData: data, currentPattern: pattern, notebookId, difficulty: diff, questionType: qType }) => {
    setApiKey(key);
    setAnalysisData(data);
    setCurrentPattern(pattern);
    setCurrentNotebookId(notebookId);
    setDifficulty(diff || 'medium');
    setQuestionType(qType || 50);
    navigate('/studio');
  };

  return (
    <>
      <BackgroundCanvas />
      <Navbar onLogout={isAuthenticated ? handleLogout : null} />
      <Routes>
        <Route
          path="/login"
          element={!isAuthenticated ? <LoginPage onLogin={handleLogin} /> : <Navigate to="/home" replace />}
        />
        <Route path="/" element={<Navigate to={isAuthenticated ? '/home' : '/login'} replace />} />
        <Route
          path="/home"
          element={
            <ProtectedRoute isAuthenticated={isAuthenticated}>
              <HomePage onNavigate={(p) => navigate(`/${p}`)} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/about"
          element={
            <ProtectedRoute isAuthenticated={isAuthenticated}>
              <AboutPage onNavigate={(p) => navigate(`/${p}`)} onLogout={handleLogout} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notebooks"
          element={
            <ProtectedRoute isAuthenticated={isAuthenticated}>
              <NotebooksPage
                onSelectNotebook={handleSelectNotebook}
                onNewAnalysis={handleNewAnalysis}
                onLogout={handleLogout}
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/upload"
          element={
            <ProtectedRoute isAuthenticated={isAuthenticated}>
              <UploadPage
                onNavigate={(p) => navigate(`/${p}`)}
                onAnalysisComplete={handleAnalysisComplete}
                showLoader={showLoader}
                hideLoader={hideLoader}
                currentNotebookId={currentNotebookId}
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/studio"
          element={
            <ProtectedRoute isAuthenticated={isAuthenticated}>
              <StudioPage
                apiKey={apiKey}
                analysisData={analysisData}
                initialPattern={currentPattern}
                notebookId={currentNotebookId}
                initialDifficulty={difficulty}
                initialQuestionType={questionType}
                onNavigate={(p) => navigate(`/${p}`)}
                showLoader={showLoader}
                hideLoader={hideLoader}
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/graph"
          element={
            <ProtectedRoute isAuthenticated={isAuthenticated}>
              <GraphPage
                analysisData={analysisData}
                notebookId={currentNotebookId}
                showLoader={showLoader}
                hideLoader={hideLoader}
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/classroom"
          element={
            <ProtectedRoute isAuthenticated={isAuthenticated}>
              <ClassroomPage
                analysisData={analysisData}
                notebookId={currentNotebookId}
                showLoader={showLoader}
                hideLoader={hideLoader}
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/slides/:notebookId"
          element={
            <ProtectedRoute isAuthenticated={isAuthenticated}>
              <SlideDeckPage
                analysisData={analysisData}
                notebookId={currentNotebookId}
                showLoader={showLoader}
                hideLoader={hideLoader}
              />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to={isAuthenticated ? '/home' : '/login'} replace />} />
      </Routes>
      <Loader visible={loaderVisible} text={loaderText} />
    </>
  );
}

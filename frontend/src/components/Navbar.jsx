import { useNavigate, useLocation } from 'react-router-dom';

export default function Navbar({ onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const activePage = location.pathname.replace('/', '') || 'home';

  return (
    <nav className="main-nav">
      <h1 className="logo" style={{ cursor: 'pointer' }} onClick={() => navigate('/home')}>🧠 NeuroGen <span className="highlight">Studio</span></h1>
      <div className="nav-links">
        <a
          href="#"
          className={`nav-link ${activePage === 'home' ? 'active' : ''}`}
          onClick={(e) => { e.preventDefault(); navigate('/home'); }}
        >
          Home
        </a>
        <a
          href="#"
          className={`nav-link ${activePage === 'about' ? 'active' : ''}`}
          onClick={(e) => { e.preventDefault(); navigate('/about'); }}
        >
          About
        </a>
        <a
          href="#"
          className="nav-link nav-cta"
          onClick={(e) => { e.preventDefault(); navigate('/notebooks'); }}
        >
          Get Started →
        </a>
        {onLogout && (
          <a
            href="#"
            className="nav-link nav-logout"
            onClick={(e) => {
              e.preventDefault();
              onLogout();
            }}
          >
            Logout
          </a>
        )}
      </div>
    </nav>
  );
}

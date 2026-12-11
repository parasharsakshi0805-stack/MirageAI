import { Link, NavLink, useNavigate } from 'react-router-dom';
import { clearToken } from '../lib/api.js';
import { Wordmark } from './Wordmark.jsx';

export function Masthead({ onLock }) {
  const navigate = useNavigate();

  const handleLock = () => {
    clearToken();
    if (onLock) onLock();
    navigate('/', { replace: true });
  };

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <Link to="/live" className="masthead-brand" aria-label="Mirage live dashboard">
          <Wordmark />
        </Link>

        <nav className="masthead-nav" aria-label="Primary">
          <NavLink
            to="/live"
            className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
          >
            Live
          </NavLink>
          <NavLink
            to="/techniques"
            className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
          >
            Techniques
          </NavLink>
          <NavLink
            to="/indicators"
            className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
          >
            Indicators
          </NavLink>
          <button type="button" className="nav-lock-btn" onClick={handleLock}>
            Lock dashboard
          </button>
        </nav>
      </div>
    </header>
  );
}

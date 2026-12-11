import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { clearToken, getToken } from '../lib/api.js';
import { connectSocket } from '../lib/socket.js';
import { useLayout } from '../lib/layout.jsx';
import { Wordmark } from '../components/Wordmark.jsx';

export function ShellV2() {
  const navigate = useNavigate();
  const { switchLayout } = useLayout();
  const [socketConnected, setSocketConnected] = useState(false);
  const [socketTick, setSocketTick] = useState(null);

  useEffect(() => {
    const token = getToken();
    if (!token) return undefined;

    const socket = connectSocket(token);

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));

    const forward = (type) => (payload) => {
      setSocketTick({ type, payload, at: Date.now() });
    };

    socket.on('session:start', forward('session:start'));
    socket.on('event:new', forward('event:new'));
    socket.on('event:classified', forward('event:classified'));
    socket.on('session:end', forward('session:end'));
    socket.on('session:profile', forward('session:profile'));

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleLock = () => {
    clearToken();
    navigate('/', { replace: true });
  };

  return (
    <div className="v2-shell">
      <aside className="v2-rail">
        <div className="v2-rail-head">
          <div className="v2-rail-top">
            <Link to="/live" className="v2-brand" aria-label="Mirage live dashboard">
              <Wordmark />
            </Link>
            <span className={`v2-stream-badge${socketConnected ? ' is-live' : ''}`}>
              {socketConnected ? 'Stream: live' : 'Stream: connecting'}
            </span>
          </div>

          <nav className="v2-nav" aria-label="Primary">
            <NavLink
              to="/live"
              className={({ isActive }) => `v2-nav-link${isActive ? ' is-active' : ''}`}
            >
              Live
            </NavLink>
            <NavLink
              to="/techniques"
              className={({ isActive }) => `v2-nav-link${isActive ? ' is-active' : ''}`}
            >
              Techniques
            </NavLink>
            <NavLink
              to="/indicators"
              className={({ isActive }) => `v2-nav-link${isActive ? ' is-active' : ''}`}
            >
              Indicators
            </NavLink>
          </nav>
        </div>

        <div className="v2-rail-actions">
          <button
            type="button"
            className="v2-text-btn"
            onClick={() => switchLayout('v1')}
          >
            Classic layout (v1)
          </button>
          <button type="button" className="v2-text-btn" onClick={handleLock}>
            Lock dashboard
          </button>
        </div>
      </aside>

      <div className="v2-main">
        <Outlet context={{ socketTick, socketConnected }} />
      </div>
    </div>
  );
}

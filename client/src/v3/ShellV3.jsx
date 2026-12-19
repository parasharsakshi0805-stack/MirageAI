import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Broadcast,
  Crosshair,
  GridFour,
  IconContext,
  LockKey,
  Pulse,
  WifiSlash,
} from '@phosphor-icons/react';
import { clearToken, fetchStats, getToken } from '../lib/api.js';
import { connectSocket } from '../lib/socket.js';

export function ShellV3() {
  const navigate = useNavigate();
  const [socketConnected, setSocketConnected] = useState(false);
  const [socketTick, setSocketTick] = useState(null);
  const [activeCount, setActiveCount] = useState(0);

  useEffect(() => {
    fetchStats()
      .then((s) => setActiveCount(s.activeSessions || 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) return undefined;

    const socket = connectSocket(token);

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));

    const forward = (type) => (payload) => {
      if (type === 'session:start') {
        setActiveCount((c) => c + 1);
      } else if (type === 'session:end') {
        setActiveCount((c) => Math.max(0, c - 1));
      }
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
    <IconContext.Provider value={{ weight: 'duotone', size: 16 }}>
      <div className="v3-shell">
        <aside className="v3-rail">
          <div>
            <div className="v3-rail-top">
              <Link to="/live" className="v3-brand" aria-label="Mirage live dashboard">
                <img
                  src="/mirage-logo-light.svg"
                  alt="Mirage"
                  className="v3-brand-logo"
                  width="150"
                  height="51"
                />
              </Link>
              <span className={`v3-stream-status${socketConnected ? ' is-live' : ''}`}>
                {socketConnected ? (
                  <Broadcast size={15} className="v3-icon" aria-hidden="true" />
                ) : (
                  <WifiSlash size={15} className="v3-icon" aria-hidden="true" />
                )}
                <span>{socketConnected ? 'Stream live' : 'Connecting'}</span>
              </span>
            </div>

            <nav className="v3-nav" aria-label="Primary">
              <NavLink
                to="/live"
                className={({ isActive }) => `v3-nav-link${isActive ? ' is-active' : ''}`}
              >
                <span className="v3-inline-label">
                  <Pulse size={18} className="v3-icon" aria-hidden="true" />
                  <span>Live</span>
                </span>
                {activeCount > 0 ? (
                  <span className="v3-nav-count">{activeCount} active</span>
                ) : null}
              </NavLink>
              <NavLink
                to="/techniques"
                className={({ isActive }) => `v3-nav-link${isActive ? ' is-active' : ''}`}
              >
                <span className="v3-inline-label">
                  <GridFour size={18} className="v3-icon" aria-hidden="true" />
                  <span>Techniques</span>
                </span>
              </NavLink>
              <NavLink
                to="/indicators"
                className={({ isActive }) => `v3-nav-link${isActive ? ' is-active' : ''}`}
              >
                <span className="v3-inline-label">
                  <Crosshair size={18} className="v3-icon" aria-hidden="true" />
                  <span>Indicators</span>
                </span>
              </NavLink>
            </nav>
          </div>

          <div className="v3-rail-footer">
            <button type="button" className="v3-text-btn" onClick={handleLock}>
              <LockKey size={16} className="v3-icon" aria-hidden="true" />
              <span>Lock dashboard</span>
            </button>
          </div>
        </aside>

        <div className="v3-main">
          <Outlet context={{ socketTick, socketConnected }} />
        </div>
      </div>
    </IconContext.Provider>
  );
}

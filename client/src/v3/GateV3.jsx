import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeSlash,
  IconContext,
  LockKey,
  SignIn,
  Warning,
} from '@phosphor-icons/react';
import { clearToken, getToken, setToken, verifyToken } from '../lib/api.js';

export function GateV3() {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (getToken()) {
      navigate('/live', { replace: true });
    }
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Enter the dashboard token.');
      return;
    }

    setChecking(true);
    setError('');
    try {
      await verifyToken(trimmed);
      setToken(trimmed);
      navigate('/live', { replace: true });
    } catch {
      clearToken();
      setError('Token was rejected by the server.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <IconContext.Provider value={{ weight: 'duotone', size: 16 }}>
      <main className="v3-gate-page">
        <div className="v3-gate-solo">
          <div className="v3-gate-logo-wrap">
            <img
              src="/mirage-logo-light.svg"
              alt="Mirage"
              className="v3-gate-logo"
              width="196"
              height="66"
            />
          </div>
          <form className="gate-form" onSubmit={handleSubmit}>
            <label htmlFor="dashboard-token" className="label-small v3-label-icon">
              <LockKey size={15} className="v3-icon" aria-hidden="true" />
              <span>Dashboard token</span>
            </label>
            <div className="v3-input-row">
              <input
                id="dashboard-token"
                type={showToken ? 'text' : 'password'}
                className="text-input"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoComplete="current-password"
                autoFocus
                disabled={checking}
              />
              <button
                type="button"
                className="btn btn-secondary v3-btn-icon"
                onClick={() => setShowToken((prev) => !prev)}
              >
                {showToken ? (
                  <EyeSlash size={16} className="v3-icon" aria-hidden="true" />
                ) : (
                  <Eye size={16} className="v3-icon" aria-hidden="true" />
                )}
                <span>{showToken ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            {error ? (
              <p className="gate-error v3-inline-label" role="alert">
                <Warning size={16} className="v3-icon" aria-hidden="true" />
                <span>{error}</span>
              </p>
            ) : null}
            <button type="submit" className="btn btn-primary v3-btn-icon" disabled={checking}>
              <SignIn size={16} className="v3-icon" aria-hidden="true" />
              <span>{checking ? 'Checking' : 'Open dashboard'}</span>
            </button>
          </form>
        </div>
      </main>
    </IconContext.Provider>
  );
}

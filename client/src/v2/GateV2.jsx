import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearToken, getToken, setToken, verifyToken } from '../lib/api.js';
import { useLayout } from '../lib/layout.jsx';
import { Wordmark } from '../components/Wordmark.jsx';

export function GateV2() {
  const navigate = useNavigate();
  const { switchLayout } = useLayout();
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
    <main className="v2-gate-page">
      <div className="v2-gate-grid">
        <div className="v2-gate-intro">
          <Wordmark />
          <h1 className="page-title">SSH honeypot console</h1>
          <ul className="v2-gate-specs">
            <li>
              <span className="label-small">Listener</span>
              <span className="mono">SSH port 2222</span>
            </li>
            <li>
              <span className="label-small">Decoy host</span>
              <span className="mono">prod-db-02 (Ubuntu 22.04.4)</span>
            </li>
            <li>
              <span className="label-small">Telemetry</span>
              <span>Live transcript, ATT&amp;CK mapping, IOCs</span>
            </li>
          </ul>
        </div>

        <div className="v2-gate-form-col">
          <form className="gate-form" onSubmit={handleSubmit}>
            <label htmlFor="dashboard-token" className="label-small">
              Dashboard token
            </label>
            <div className="v2-input-row">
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
                className="btn btn-secondary"
                onClick={() => setShowToken((prev) => !prev)}
              >
                {showToken ? 'Hide' : 'Show'}
              </button>
            </div>
            {error ? (
              <p className="gate-error" role="alert">
                {error}
              </p>
            ) : null}
            <button type="submit" className="btn btn-primary" disabled={checking}>
              {checking ? 'Checking' : 'Open dashboard'}
            </button>
          </form>

          <div>
            <button
              type="button"
              className="v2-text-btn"
              onClick={() => switchLayout('v1')}
            >
              Classic layout (v1)
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

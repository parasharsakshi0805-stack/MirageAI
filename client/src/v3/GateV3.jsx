import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
    <main className="v3-gate-page">
      <div className="v3-gate-solo">
        <form className="gate-form" onSubmit={handleSubmit}>
          <label htmlFor="dashboard-token" className="label-small">
            Dashboard token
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
      </div>
    </main>
  );
}
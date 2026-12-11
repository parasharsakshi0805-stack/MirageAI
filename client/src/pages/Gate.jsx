import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearToken, getToken, setToken, verifyToken } from '../lib/api.js';
import { Wordmark } from '../components/Wordmark.jsx';

export function Gate() {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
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
    <main className="gate-page">
      <div className="gate-inner">
        <div className="gate-wordmark">
          <Wordmark />
        </div>
        <form className="gate-form" onSubmit={handleSubmit}>
          <label htmlFor="dashboard-token" className="label-small">
            Dashboard token
          </label>
          <input
            id="dashboard-token"
            type="password"
            className="text-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="current-password"
            autoFocus
            disabled={checking}
          />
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

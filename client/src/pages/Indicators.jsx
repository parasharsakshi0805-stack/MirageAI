import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  clearToken,
  downloadIndicators,
  fetchIndicators,
  fetchStats,
  UnauthorizedError,
} from '../lib/api.js';
import { formatShortDateTime } from '../lib/format.js';
import { LoadingLine } from '../components/Wordmark.jsx';

export function Indicators() {
  const navigate = useNavigate();
  const [typeFilter, setTypeFilter] = useState('');
  const [indicators, setIndicators] = useState([]);
  const [topCredentials, setTopCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const handleAuthError = useCallback(
    (err) => {
      if (err instanceof UnauthorizedError) {
        clearToken();
        navigate('/', { replace: true });
        return true;
      }
      return false;
    },
    [navigate]
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [indRes, statsRes] = await Promise.all([
          fetchIndicators({ type: typeFilter, limit: 200 }),
          fetchStats(),
        ]);
        if (cancelled) return;
        setIndicators(indRes.indicators || []);
        setTopCredentials(statsRes.topCredentials || []);
      } catch (err) {
        if (!cancelled && !handleAuthError(err)) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [typeFilter, handleAuthError]);

  const handleExport = async (format) => {
    setError('');
    try {
      await downloadIndicators(format, typeFilter);
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message);
      }
    }
  };

  return (
    <main className="page-container">
      <h1 className="page-title">Indicators</h1>

      <div className="toolbar">
        <div className="filter-group">
          <label htmlFor="indicator-type-filter" className="label-small">
            Type
          </label>
          <select
            id="indicator-type-filter"
            className="select-input"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">All types</option>
            <option value="ipv4">IPv4</option>
            <option value="url">URL</option>
            <option value="domain">Domain</option>
          </select>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleExport('csv')}
          >
            Export indicators as CSV
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleExport('json')}
          >
            Export indicators as JSON
          </button>
        </div>
      </div>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <LoadingLine label="Loading indicators" />
      ) : (
        <>
          <section className="detail-section" aria-label="Network indicators">
            {indicators.length === 0 ? (
              <p className="empty-state">
                No external indicators recorded yet. Run commands referencing an IP address, URL, or domain over SSH to collect indicators.
              </p>
            ) : (
              <table className="ruled-table">
                <thead>
                  <tr>
                    <th scope="col">Value</th>
                    <th scope="col">Type</th>
                    <th scope="col">Count</th>
                    <th scope="col">First seen</th>
                    <th scope="col">Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  {indicators.map((ind) => (
                    <tr key={`${ind.type}:${ind.value}`}>
                      <td data-label="Value" className="mono break-cell">
                        {ind.value}
                      </td>
                      <td data-label="Type" className="mono">
                        {ind.type}
                      </td>
                      <td data-label="Count" className="mono num-cell">
                        {ind.count}
                      </td>
                      <td data-label="First seen" className="mono">
                        {formatShortDateTime(ind.firstSeen)}
                      </td>
                      <td data-label="Last seen" className="mono">
                        {formatShortDateTime(ind.lastSeen)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="detail-section" aria-label="Top attempted credentials">
            <h2 className="section-heading">Top attempted credentials</h2>
            {topCredentials.length === 0 ? (
              <p className="empty-state">
                No password attempts recorded yet. Connect with <code>ssh root@localhost -p 2222</code> and enter credentials.
              </p>
            ) : (
              <table className="ruled-table">
                <thead>
                  <tr>
                    <th scope="col">Username</th>
                    <th scope="col">Password</th>
                    <th scope="col">Attempts</th>
                  </tr>
                </thead>
                <tbody>
                  {topCredentials.map((cred, idx) => (
                    <tr key={`${cred.username}:${cred.password}:${idx}`}>
                      <td data-label="Username" className="mono">
                        {cred.username || '—'}
                      </td>
                      <td data-label="Password" className="mono break-cell">
                        {cred.password || '(empty)'}
                      </td>
                      <td data-label="Attempts" className="mono num-cell">
                        {cred.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </main>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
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

export function IndicatorsV2() {
  const navigate = useNavigate();
  const [typeFilter, setTypeFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [indicators, setIndicators] = useState([]);
  const [topCredentials, setTopCredentials] = useState([]);
  const [copiedValue, setCopiedValue] = useState('');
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

  const filteredIndicators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return indicators;
    return indicators.filter((ind) => (ind.value || '').toLowerCase().includes(q));
  }, [indicators, searchQuery]);

  const typeCounts = useMemo(() => {
    let ipv4 = 0;
    let url = 0;
    let domain = 0;
    for (const ind of indicators) {
      if (ind.type === 'ipv4') ipv4 += 1;
      else if (ind.type === 'url') url += 1;
      else if (ind.type === 'domain') domain += 1;
    }
    return { total: indicators.length, ipv4, url, domain };
  }, [indicators]);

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

  const handleCopy = async (value) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedValue(value);
    } catch {
      setCopiedValue('');
    }
  };

  return (
    <main>
      <div className="v2-page-head">
        <h1 className="page-title">Indicators</h1>
        {copiedValue ? (
          <span className="v2-copy-notice" role="status">
            Copied {copiedValue}
          </span>
        ) : null}
      </div>

      <section className="v2-matrix-summary" aria-label="Indicator summary">
        <div className="v2-meta-cell">
          <span className="label-small">Listed indicators</span>
          <span className="mono">{typeCounts.total}</span>
        </div>
        <div className="v2-meta-cell">
          <span className="label-small">IPv4</span>
          <span className="mono">{typeCounts.ipv4}</span>
        </div>
        <div className="v2-meta-cell">
          <span className="label-small">URLs</span>
          <span className="mono">{typeCounts.url}</span>
        </div>
        <div className="v2-meta-cell">
          <span className="label-small">Domains</span>
          <span className="mono">{typeCounts.domain}</span>
        </div>
      </section>

      <div className="v2-controls-bar">
        <div className="v2-controls-groups">
          <div className="v2-segmented" role="group" aria-label="Indicator type filter">
            {[
              { label: 'All', value: '' },
              { label: 'IPv4', value: 'ipv4' },
              { label: 'URL', value: 'url' },
              { label: 'Domain', value: 'domain' },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                className={`v2-seg-btn${typeFilter === opt.value ? ' is-active' : ''}`}
                onClick={() => setTypeFilter(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="v2-search-wrap">
            <input
              type="search"
              className="text-input"
              aria-label="Filter indicator value"
              placeholder="Filter indicator value"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSearchQuery('')}
              >
                Clear
              </button>
            ) : null}
          </div>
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
        <div className="v2-indicators-split">
          <section aria-label="Network indicators">
            {filteredIndicators.length === 0 ? (
              <p className="empty-state">
                {indicators.length === 0
                  ? 'No external indicators recorded yet. Run commands referencing an IP address, URL, or domain over SSH to collect indicators.'
                  : 'No indicators match the search filter.'}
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
                  {filteredIndicators.map((ind) => (
                    <tr key={`${ind.type}:${ind.value}`}>
                      <td data-label="Value" className="mono break-cell">
                        <button
                          type="button"
                          className="v2-copy-btn"
                          title="Copy indicator value"
                          onClick={() => handleCopy(ind.value)}
                        >
                          {ind.value}
                        </button>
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

          <section className="v2-creds-col" aria-label="Top attempted credentials">
            <h2 className="section-heading" style={{ marginBottom: '16px' }}>
              Top attempted credentials
            </h2>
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
        </div>
      )}
    </main>
  );
}

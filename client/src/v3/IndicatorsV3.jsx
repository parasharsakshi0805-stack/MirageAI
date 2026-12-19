import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import {
  Broadcast,
  Check,
  Copy,
  FileCode,
  FileCsv,
  GlobeHemisphereWest,
  Key,
  LinkSimple,
  X,
} from '@phosphor-icons/react';
import {
  clearToken,
  downloadIndicators,
  fetchIndicators,
  fetchSessions,
  fetchStats,
  UnauthorizedError,
} from '../lib/api.js';
import { formatShortDateTime } from '../lib/format.js';
import { LoadingLine } from '../components/Wordmark.jsx';
import { OriginAndIocCharts } from './ChartsV3.jsx';

export function IndicatorsV3() {
  const navigate = useNavigate();
  const { socketTick } = useOutletContext() || {};
  const [typeFilter, setTypeFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [indicators, setIndicators] = useState([]);
  const [allIndicators, setAllIndicators] = useState([]);
  const [sessions, setSessions] = useState([]);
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

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [indRes, allIndRes, statsRes, sessRes] = await Promise.all([
        fetchIndicators({ type: typeFilter, limit: 200 }),
        fetchIndicators({ limit: 500 }),
        fetchStats(),
        fetchSessions({ limit: 100 }),
      ]);
      setIndicators(indRes.indicators || []);
      setAllIndicators(allIndRes.indicators || []);
      setTopCredentials(statsRes.topCredentials || []);
      setSessions(sessRes.sessions || []);
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [typeFilter, handleAuthError]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (
      socketTick?.type === 'event:new' ||
      socketTick?.type === 'session:start' ||
      socketTick?.type === 'session:end'
    ) {
      loadData();
    }
  }, [socketTick, loadData]);

  const filteredIndicators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return indicators;
    return indicators.filter((ind) => (ind.value || '').toLowerCase().includes(q));
  }, [indicators, searchQuery]);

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
      <div className="v3-page-head">
        <h1 className="page-title">Indicators</h1>
        {copiedValue ? (
          <span className="v3-copy-notice v3-inline-label" role="status">
            <Check size={14} className="v3-icon" aria-hidden="true" />
            <span>Copied {copiedValue}</span>
          </span>
        ) : null}
      </div>

      {!loading ? (
        <OriginAndIocCharts
          sessions={sessions}
          indicators={allIndicators}
          activeType={typeFilter}
          onSelectType={setTypeFilter}
        />
      ) : null}

      <div className="v3-controls-bar">
        <div className="v3-controls-groups">
          <div className="v3-segmented" role="group" aria-label="Indicator type filter">
            {[
              { label: 'All', value: '' },
              { label: 'IPv4', value: 'ipv4' },
              { label: 'URL', value: 'url' },
              { label: 'Domain', value: 'domain' },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                className={`v3-seg-btn${typeFilter === opt.value ? ' is-active' : ''}`}
                onClick={() => setTypeFilter(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="v3-search-wrap">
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
                className="btn btn-secondary v3-btn-icon"
                onClick={() => setSearchQuery('')}
              >
                <X size={14} className="v3-icon" aria-hidden="true" />
                <span>Clear</span>
              </button>
            ) : null}
          </div>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-primary v3-btn-icon"
            onClick={() => handleExport('csv')}
          >
            <FileCsv size={16} className="v3-icon" aria-hidden="true" />
            <span>Export indicators as CSV</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary v3-btn-icon"
            onClick={() => handleExport('json')}
          >
            <FileCode size={16} className="v3-icon" aria-hidden="true" />
            <span>Export indicators as JSON</span>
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
        <div className="v3-indicators-split">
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
                          className="v3-copy-btn v3-inline-label"
                          title="Copy indicator value"
                          onClick={() => handleCopy(ind.value)}
                        >
                          <Copy size={14} className="v3-icon" aria-hidden="true" />
                          <span>{ind.value}</span>
                        </button>
                      </td>
                      <td data-label="Type">
                        <span className={`v3-ioc-badge v3-inline-label is-${ind.type}`}>
                          {ind.type === 'ipv4' ? (
                            <GlobeHemisphereWest size={13} className="v3-icon" aria-hidden="true" />
                          ) : ind.type === 'url' ? (
                            <LinkSimple size={13} className="v3-icon" aria-hidden="true" />
                          ) : (
                            <Broadcast size={13} className="v3-icon" aria-hidden="true" />
                          )}
                          <span>{ind.type}</span>
                        </span>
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

          <section className="v3-creds-col" aria-label="Top attempted credentials">
            <h2 className="section-heading v3-inline-label" style={{ marginBottom: '16px' }}>
              <Key size={18} className="v3-icon" aria-hidden="true" />
              <span>Top attempted credentials</span>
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

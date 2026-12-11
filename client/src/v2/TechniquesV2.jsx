import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { clearToken, fetchStats, UnauthorizedError } from '../lib/api.js';
import { LoadingLine } from '../components/Wordmark.jsx';

const TACTICS = [
  'Initial Access',
  'Execution',
  'Persistence',
  'Privilege Escalation',
  'Defense Evasion',
  'Credential Access',
  'Discovery',
  'Lateral Movement',
  'Collection',
  'Command and Control',
  'Exfiltration',
  'Impact',
];

function normalizeTactic(rawTactic) {
  if (!rawTactic) return 'Execution';
  const lower = String(rawTactic).trim().toLowerCase();
  const exact = TACTICS.find((t) => t.toLowerCase() === lower);
  if (exact) return exact;
  const partial = TACTICS.find((t) => lower.includes(t.toLowerCase()));
  return partial || 'Execution';
}

function getHeatStep(count, maxCount) {
  if (!maxCount || maxCount <= 1) return 1;
  const ratio = count / maxCount;
  if (ratio <= 0.2) return 1;
  if (ratio <= 0.4) return 2;
  if (ratio <= 0.6) return 3;
  if (ratio <= 0.8) return 4;
  return 5;
}

export function TechniquesV2() {
  const navigate = useNavigate();
  const { socketTick } = useOutletContext() || {};
  const [techniques, setTechniques] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTech, setSelectedTech] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    try {
      const stats = await fetchStats();
      setTechniques(stats.techniqueFrequency || []);
      setError('');
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        clearToken();
        navigate('/', { replace: true });
        return;
      }
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    if (socketTick?.type === 'event:classified') {
      loadStats();
    }
  }, [socketTick, loadStats]);

  const observed = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (techniques || []).filter((t) => {
      if (!(t.count > 0)) return false;
      if (!q) return true;
      return (
        (t.techniqueId || '').toLowerCase().includes(q) ||
        (t.techniqueName || '').toLowerCase().includes(q) ||
        (t.tactic || '').toLowerCase().includes(q)
      );
    });
  }, [techniques, searchQuery]);

  const totalHits = useMemo(
    () => (techniques || []).reduce((sum, t) => sum + (t.count || 0), 0),
    [techniques]
  );

  const activeTacticCount = useMemo(() => {
    const set = new Set();
    for (const t of techniques || []) {
      if (t.count > 0) set.add(normalizeTactic(t.tactic));
    }
    return set.size;
  }, [techniques]);

  const maxCount = useMemo(
    () => Math.max(...observed.map((t) => t.count), 1),
    [observed]
  );

  const byTactic = useMemo(() => {
    const map = new Map(TACTICS.map((t) => [t, []]));
    for (const item of observed) {
      map.get(normalizeTactic(item.tactic)).push(item);
    }
    return map;
  }, [observed]);

  const maxRows = useMemo(
    () => Math.max(...TACTICS.map((t) => byTactic.get(t).length), 1),
    [byTactic]
  );

  return (
    <main>
      <div className="v2-page-head">
        <h1 className="page-title">MITRE ATT&amp;CK matrix</h1>
        <div className="v2-heat-legend">
          <span className="label-small">Frequency</span>
          <span className="v2-heat-swatches" aria-hidden="true">
            <span className="v2-heat-swatch" style={{ backgroundColor: '#EFE6D2' }} />
            <span className="v2-heat-swatch" style={{ backgroundColor: '#E2CFA3' }} />
            <span className="v2-heat-swatch" style={{ backgroundColor: '#D1A768' }} />
            <span className="v2-heat-swatch" style={{ backgroundColor: '#C27B3E' }} />
            <span className="v2-heat-swatch" style={{ backgroundColor: '#B8391A' }} />
          </span>
        </div>
      </div>

      <section className="v2-matrix-summary" aria-label="Technique coverage">
        <div className="v2-meta-cell">
          <span className="label-small">Observed techniques</span>
          <span className="mono">{(techniques || []).filter((t) => t.count > 0).length}</span>
        </div>
        <div className="v2-meta-cell">
          <span className="label-small">Active tactics</span>
          <span className="mono">{activeTacticCount} / 12</span>
        </div>
        <div className="v2-meta-cell">
          <span className="label-small">Classified events</span>
          <span className="mono">{totalHits}</span>
        </div>
        <div className="v2-meta-cell">
          <span className="label-small">Peak technique hits</span>
          <span className="mono">{maxCount}</span>
        </div>
      </section>

      <div className="v2-controls-bar">
        <span className="label-small">Click any observed cell to inspect or filter sessions</span>
        <div className="v2-search-wrap">
          <input
            type="search"
            className="text-input"
            aria-label="Filter techniques by ID, name, or tactic"
            placeholder="Filter technique ID or name"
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

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <LoadingLine label="Loading techniques" />
      ) : observed.length === 0 ? (
        <p className="empty-state">
          {(techniques || []).length === 0
            ? 'No ATT&CK techniques observed yet. Connect with ssh root@localhost -p 2222 and run commands to populate the matrix.'
            : 'No observed techniques match that filter.'}
        </p>
      ) : (
        <div className="matrix-section">
          <p className="matrix-scroll-hint">Scroll sideways to see more tactics.</p>
          <div className="matrix-scroll" role="region" aria-label="MITRE ATT&CK technique matrix" tabIndex={0}>
            <table className="matrix-table">
              <thead>
                <tr>
                  {TACTICS.map((tactic) => (
                    <th key={tactic} scope="col">
                      {tactic}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: maxRows }, (_, rowIdx) => (
                  <tr key={rowIdx}>
                    {TACTICS.map((tactic) => {
                      const cell = byTactic.get(tactic)[rowIdx];
                      if (!cell) {
                        return <td key={tactic} className="matrix-empty-cell" />;
                      }
                      const step = getHeatStep(cell.count, maxCount);
                      const isSelected = selectedTech?.techniqueId === cell.techniqueId;
                      return (
                        <td
                          key={tactic}
                          className={`matrix-cell heat-${step}${isSelected ? ' is-selected' : ''}`}
                          tabIndex={0}
                          role="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedTech(isSelected ? null : cell)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedTech(isSelected ? null : cell);
                            }
                          }}
                        >
                          <div className="matrix-cell-id mono">{cell.techniqueId}</div>
                          <div className="matrix-cell-name">{cell.techniqueName}</div>
                          <div className="matrix-cell-count mono">{cell.count}</div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedTech ? (
            <div className="v2-tech-inspector">
              <div>
                <span className="label-small">Selected technique</span>
                <div>
                  <span className="mono">{selectedTech.techniqueId}</span> — {selectedTech.techniqueName} ({normalizeTactic(selectedTech.tactic)}, {selectedTech.count}{' '}
                  {selectedTech.count === 1 ? 'hit' : 'hits'},{' '}
                  {totalHits > 0 ? Math.round((selectedTech.count / totalHits) * 100) : 0}% of classified events)
                </div>
              </div>
              <Link
                to={`/live?search=${encodeURIComponent(selectedTech.techniqueId)}`}
                className="btn btn-secondary"
              >
                View sessions using {selectedTech.techniqueId}
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </main>
  );
}

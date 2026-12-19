import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { ArrowSquareOut, GridFour, X } from '@phosphor-icons/react';
import { clearToken, fetchStats, UnauthorizedError } from '../lib/api.js';
import { getTacticMeta, normalizeTacticName, TACTIC_ORDER } from '../lib/tactics.js';
import { LoadingLine } from '../components/Wordmark.jsx';
import { DominantTechniquesChart } from './ChartsV3.jsx';

function getHeatStep(count, maxCount) {
  if (!maxCount || maxCount <= 1) return 1;
  const ratio = count / maxCount;
  if (ratio <= 0.2) return 1;
  if (ratio <= 0.4) return 2;
  if (ratio <= 0.6) return 3;
  if (ratio <= 0.8) return 4;
  return 5;
}

export function TechniquesV3() {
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
      if (t.count > 0) set.add(normalizeTacticName(t.tactic));
    }
    return set.size;
  }, [techniques]);

  const maxCount = useMemo(
    () => Math.max(...observed.map((t) => t.count), 1),
    [observed]
  );

  const byTactic = useMemo(() => {
    const map = new Map(TACTIC_ORDER.map((t) => [t, []]));
    for (const item of observed) {
      map.get(normalizeTacticName(item.tactic)).push(item);
    }
    return map;
  }, [observed]);

  const maxRows = useMemo(
    () => Math.max(...TACTIC_ORDER.map((t) => byTactic.get(t).length), 1),
    [byTactic]
  );

  const selectedMeta = selectedTech ? getTacticMeta(selectedTech.tactic) : null;

  return (
    <main>
      <div className="v3-page-head">
        <h1 className="page-title">MITRE ATT&amp;CK matrix</h1>
        <div className="v3-tactic-legend">
          <span className="label-small">Hit ramp</span>
          <span className="v3-swatch-sq" style={{ backgroundColor: '#FFF2C2', border: '1px solid #D6CEF0' }} />
          <span className="v3-swatch-sq" style={{ backgroundColor: '#FFD166' }} />
          <span className="v3-swatch-sq" style={{ backgroundColor: '#FF9F43' }} />
          <span className="v3-swatch-sq" style={{ backgroundColor: '#FF5E7E' }} />
          <span className="v3-swatch-sq" style={{ backgroundColor: '#7C2AE8' }} />
        </div>
      </div>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <LoadingLine label="Loading techniques" />
      ) : (
        <>
          <section className="v3-tech-top" aria-label="Technique dominance and summary">
            <DominantTechniquesChart
              techniques={techniques}
              selectedTechId={selectedTech?.techniqueId}
              onSelectTech={setSelectedTech}
            />

            <div className="v3-tech-summary">
              <div className="v3-summary-nums">
                <div>
                  <div className="v3-kpi-num">{(techniques || []).filter((t) => t.count > 0).length}</div>
                  <div className="label-small">Techniques</div>
                </div>
                <div>
                  <div className="v3-kpi-num">{activeTacticCount} / 12</div>
                  <div className="label-small">Tactics</div>
                </div>
                <div>
                  <div className="v3-kpi-num">{totalHits}</div>
                  <div className="label-small">Events</div>
                </div>
              </div>

              {selectedTech ? (
                <div className="v3-tech-dossier">
                  <div>
                    <span
                      className="v3-tactic-pill"
                      style={{
                        backgroundColor: selectedMeta.tint,
                        borderColor: selectedMeta.color,
                        color: selectedMeta.color,
                      }}
                    >
                      {selectedMeta.tactic}
                    </span>
                  </div>
                  <div>
                    <strong className="mono">{selectedTech.techniqueId}</strong> — {selectedTech.techniqueName}
                  </div>
                  <div className="label-small">
                    {selectedTech.count} {selectedTech.count === 1 ? 'hit' : 'hits'} ·{' '}
                    {totalHits > 0 ? Math.round((selectedTech.count / totalHits) * 100) : 0}% of classified commands
                  </div>
                  <div>
                    <Link
                      to={`/live?search=${encodeURIComponent(selectedTech.techniqueId)}`}
                      className="btn btn-secondary v3-btn-icon"
                    >
                      <span>View sessions using {selectedTech.techniqueId}</span>
                      <ArrowSquareOut size={15} className="v3-icon" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ) : (
                <p className="empty-state">
                  Select a lollipop stem or matrix cell to inspect share of traffic and jump to matching sessions.
                </p>
              )}
            </div>
          </section>

          <div className="v3-controls-bar">
            <span className="label-small v3-label-icon">
              <GridFour size={15} className="v3-icon" aria-hidden="true" />
              <span>Observed technique matrix</span>
            </span>
            <div className="v3-search-wrap">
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
                  className="btn btn-secondary v3-btn-icon"
                  onClick={() => setSearchQuery('')}
                >
                  <X size={14} className="v3-icon" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              ) : null}
            </div>
          </div>

          {observed.length === 0 ? (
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
                      {TACTIC_ORDER.map((tactic) => {
                        const meta = getTacticMeta(tactic);
                        return (
                          <th
                            key={tactic}
                            scope="col"
                            style={{ borderTop: `3px solid ${meta.color}` }}
                          >
                            {tactic}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: maxRows }, (_, rowIdx) => (
                      <tr key={rowIdx}>
                        {TACTIC_ORDER.map((tactic) => {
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
            </div>
          )}
        </>
      )}
    </main>
  );
}

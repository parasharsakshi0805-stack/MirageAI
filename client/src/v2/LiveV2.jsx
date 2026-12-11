import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  clearToken,
  fetchSessionDetail,
  fetchSessions,
  fetchStats,
  UnauthorizedError,
} from '../lib/api.js';
import { formatShortDateTime, getSeverityInfo } from '../lib/format.js';
import { Transcript } from '../components/Transcript.jsx';
import { LoadingLine } from '../components/Wordmark.jsx';

function HourlySvgChart({ buckets }) {
  const [activeIdx, setActiveIdx] = useState(null);
  const list = buckets && buckets.length > 0 ? buckets : [];
  const maxCount = Math.max(...list.map((b) => b.count || 0), 1);
  const total24h = list.reduce((sum, b) => sum + (b.count || 0), 0);

  const inspected =
    activeIdx !== null && list[activeIdx] ? list[activeIdx] : null;
  const inspectedLabel = inspected
    ? `${inspected.hour.slice(11, 16)} UTC — ${inspected.count} ${inspected.count === 1 ? 'cmd' : 'cmds'}`
    : `${total24h} cmds in 24h`;

  return (
    <div className="v2-chart-cell">
      <div className="v2-chart-header">
        <span className="label-small">Commands / hour (24h)</span>
        <span className="v2-chart-readout">{inspectedLabel}</span>
      </div>
      <svg
        className="v2-spark-svg"
        viewBox="0 0 240 56"
        preserveAspectRatio="none"
        role="img"
        aria-label="Commands per hour over the last 24 hours"
      >
        <line x1="0" y1="55" x2="240" y2="55" stroke="#CFC6B3" strokeWidth="1" />
        {list.map((bucket, idx) => {
          const count = bucket.count || 0;
          const barHeight = count === 0 ? 2 : Math.max(4, Math.round((count / maxCount) * 48));
          const x = idx * 10 + 1;
          const y = 54 - barHeight;
          const isSelected = activeIdx === idx;
          const fill = isSelected ? '#B8391A' : count > 0 ? '#1C1B18' : '#CFC6B3';

          return (
            <rect
              key={bucket.hour}
              x={x}
              y={y}
              width="7"
              height={barHeight}
              fill={fill}
              className="v2-spark-bar"
              tabIndex={0}
              role="button"
              aria-label={`${bucket.hour.slice(11, 16)} UTC: ${count} commands`}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
              onFocus={() => setActiveIdx(idx)}
              onBlur={() => setActiveIdx(null)}
              onClick={() => setActiveIdx(isSelected ? null : idx)}
            />
          );
        })}
      </svg>
    </div>
  );
}

export function LiveV2() {
  const navigate = useNavigate();
  const { socketTick } = useOutletContext() || {};
  const [searchParams] = useSearchParams();

  const [stats, setStats] = useState({
    totalSessions: 0,
    activeSessions: 0,
    totalCommands: 0,
    distinctSourceIps: 0,
    commandsPerHour: [],
  });
  const [sessions, setSessions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [minSeverity, setMinSeverity] = useState(1);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('search') || '');

  const [selectedId, setSelectedId] = useState('');
  const selectedIdRef = useRef('');
  selectedIdRef.current = selectedId;

  const [selectedEvents, setSelectedEvents] = useState([]);
  const [eventFilter, setEventFilter] = useState('all');
  const [techFilter, setTechFilter] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const [freshKeys, setFreshKeys] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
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

  const loadSelectedSession = useCallback(
    async (sessionId) => {
      if (!sessionId) {
        setSelectedEvents([]);
        return;
      }
      setDetailLoading(true);
      try {
        const data = await fetchSessionDetail(sessionId);
        setSelectedEvents(data.events || []);
        setFreshKeys(new Set());
        setTechFilter('');
      } catch (err) {
        if (!handleAuthError(err)) {
          setError(err.message);
        }
      } finally {
        setDetailLoading(false);
      }
    },
    [handleAuthError]
  );

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      setLoading(true);
      setError('');
      try {
        const [statsRes, sessionsRes] = await Promise.all([
          fetchStats(),
          fetchSessions({ status: statusFilter, limit: 50 }),
        ]);
        if (cancelled) return;
        setStats(statsRes);
        const list = sessionsRes.sessions || [];
        setSessions(list);
        if (list.length > 0) {
          const keepCurrent = list.some((s) => s.sessionId === selectedIdRef.current);
          const nextId = keepCurrent ? selectedIdRef.current : list[0].sessionId;
          setSelectedId(nextId);
          loadSelectedSession(nextId);
        } else {
          setSelectedId('');
          setSelectedEvents([]);
        }
      } catch (err) {
        if (!cancelled && !handleAuthError(err)) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, handleAuthError, loadSelectedSession]);

  // Apply real-time socket events forwarded from ShellV2
  useEffect(() => {
    if (!socketTick) return;
    const { type, payload } = socketTick;

    if (type === 'session:start') {
      setSessions((prev) => {
        if (prev.some((s) => s.sessionId === payload.sessionId)) return prev;
        return [payload, ...prev];
      });
      setStats((prev) => ({
        ...prev,
        totalSessions: prev.totalSessions + 1,
        activeSessions: prev.activeSessions + 1,
      }));
      fetchStats().then(setStats).catch(() => {});
      if (!selectedIdRef.current) {
        setSelectedId(payload.sessionId);
        setSelectedEvents([]);
      }
    } else if (type === 'event:new') {
      if (payload.type === 'command') {
        setStats((prev) => ({
          ...prev,
          totalCommands: prev.totalCommands + 1,
        }));
        setSessions((prev) =>
          prev.map((s) =>
            s.sessionId === payload.sessionId
              ? { ...s, commandCount: (s.commandCount || 0) + 1 }
              : s
          )
        );
      } else if (payload.type === 'auth' && payload.output === 'Accepted password') {
        const acceptedUser = payload.credentials?.username || '';
        if (acceptedUser) {
          setSessions((prev) =>
            prev.map((s) =>
              s.sessionId === payload.sessionId ? { ...s, username: acceptedUser } : s
            )
          );
        }
      }

      if (selectedIdRef.current === payload.sessionId) {
        const key = payload._id || `${payload.sessionId}-${payload.seq}`;
        setFreshKeys((prev) => {
          const next = new Set(prev);
          next.add(key);
          return next;
        });
        setSelectedEvents((prev) => {
          if (prev.some((item) => item.seq === payload.seq && item.sessionId === payload.sessionId)) {
            return prev;
          }
          return [...prev, payload];
        });
      }
    } else if (type === 'event:classified') {
      const sev = payload.classification?.severity || 1;
      const techId = payload.classification?.techniqueId;

      setSessions((prev) =>
        prev.map((s) => {
          if (s.sessionId !== payload.sessionId) return s;
          const nextTechs =
            techId && !(s.techniques || []).includes(techId)
              ? [...(s.techniques || []), techId]
              : s.techniques || [];
          return {
            ...s,
            maxSeverity: Math.max(s.maxSeverity || 1, sev),
            techniques: nextTechs,
          };
        })
      );

      if (selectedIdRef.current === payload.sessionId) {
        setSelectedEvents((prev) =>
          prev.map((item) =>
            item.seq === payload.seq ? { ...item, classification: payload.classification } : item
          )
        );
      }
    } else if (type === 'session:end') {
      setSessions((prev) =>
        prev.map((s) =>
          s.sessionId === payload.sessionId
            ? { ...s, status: 'ended', endedAt: payload.endedAt }
            : s
        )
      );
      setStats((prev) => ({
        ...prev,
        activeSessions: Math.max(0, prev.activeSessions - 1),
      }));
      fetchStats().then(setStats).catch(() => {});
    } else if (type === 'session:profile') {
      setSessions((prev) =>
        prev.map((s) =>
          s.sessionId === payload.sessionId ? { ...s, profile: payload.profile } : s
        )
      );
    }
  }, [socketTick]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if ((s.maxSeverity || 1) < minSeverity) return false;
      if (!q) return true;
      const techs = (s.techniques || []).join(' ').toLowerCase();
      return (
        (s.srcIp || '').toLowerCase().includes(q) ||
        (s.username || '').toLowerCase().includes(q) ||
        techs.includes(q)
      );
    });
  }, [sessions, minSeverity, searchQuery]);

  const selectedSession =
    filteredSessions.find((s) => s.sessionId === selectedId) ||
    sessions.find((s) => s.sessionId === selectedId) ||
    null;

  const filteredEvents = useMemo(() => {
    return selectedEvents.filter((ev) => {
      if (techFilter && ev.classification?.techniqueId !== techFilter) {
        return false;
      }
      if (eventFilter === 'commands') return ev.type === 'command';
      if (eventFilter === 'high') return (ev.classification?.severity || 1) >= 4;
      if (eventFilter === 'iocs') return ev.iocs && ev.iocs.length > 0;
      return true;
    });
  }, [selectedEvents, eventFilter, techFilter]);

  const handleSelectSession = (session) => {
    if (window.matchMedia('(max-width: 767px)').matches) {
      navigate(`/sessions/${encodeURIComponent(session.sessionId)}`);
      return;
    }
    setSelectedId(session.sessionId);
    loadSelectedSession(session.sessionId);
  };

  const handleLedgerKeyDown = (e, idx) => {
    if (e.key === 'ArrowDown' && idx + 1 < filteredSessions.length) {
      e.preventDefault();
      handleSelectSession(filteredSessions[idx + 1]);
    } else if (e.key === 'ArrowUp' && idx > 0) {
      e.preventDefault();
      handleSelectSession(filteredSessions[idx - 1]);
    }
  };

  return (
    <main>
      <div className="v2-page-head">
        <h1 className="page-title">Live sessions</h1>
        <span className="label-small">
          {filteredSessions.length} {filteredSessions.length === 1 ? 'session' : 'sessions'} shown
        </span>
      </div>

      <section className="v2-telemetry-band" aria-label="Session totals and activity">
        <div className="stats-strip">
          <div className="stat-item">
            <div className="stat-value">{stats.totalSessions}</div>
            <div className="label-small">Sessions</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">{stats.activeSessions}</div>
            <div className="label-small">Active now</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">{stats.totalCommands}</div>
            <div className="label-small">Commands</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">{stats.distinctSourceIps}</div>
            <div className="label-small">Distinct source IPs</div>
          </div>
        </div>
        <HourlySvgChart buckets={stats.commandsPerHour} />
      </section>

      <div className="v2-controls-bar">
        <div className="v2-controls-groups">
          <div className="v2-segmented" role="group" aria-label="Session status filter">
            {[
              { label: 'All', value: '' },
              { label: 'Active', value: 'active' },
              { label: 'Ended', value: 'ended' },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                className={`v2-seg-btn${statusFilter === item.value ? ' is-active' : ''}`}
                onClick={() => setStatusFilter(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="v2-segmented" role="group" aria-label="Minimum severity filter">
            {[
              { label: 'All severities', value: 1 },
              { label: 'Medium+', value: 3 },
              { label: 'High only', value: 4 },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                className={`v2-seg-btn${minSeverity === item.value ? ' is-active' : ''}`}
                onClick={() => setMinSeverity(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="v2-search-wrap">
          <input
            type="search"
            className="text-input"
            aria-label="Filter sessions by IP, user, or technique"
            placeholder="Filter IP, user, or T-ID"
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
        <LoadingLine label="Loading sessions" />
      ) : filteredSessions.length === 0 ? (
        <p className="empty-state">
          {sessions.length === 0
            ? 'No sessions yet. Connect with ssh root@localhost -p 2222 and type any password twice.'
            : 'No sessions match the current filters.'}
        </p>
      ) : (
        <div className="v2-live-split">
          <section aria-label="Sessions ledger">
            <ul className="v2-ledger-list">
              {filteredSessions.map((session, idx) => {
                const isSelected = session.sessionId === selectedId;
                const isActive = session.status === 'active';
                const sev = getSeverityInfo(session.maxSeverity);
                const techs = session.techniques || [];

                return (
                  <li key={session.sessionId} className="v2-ledger-item">
                    <button
                      type="button"
                      className={`v2-ledger-btn${isSelected ? ' is-selected' : ''}`}
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => handleSelectSession(session)}
                      onKeyDown={(e) => handleLedgerKeyDown(e, idx)}
                    >
                      <div className="v2-ledger-top">
                        <div className="v2-ledger-main">
                          <span className={isActive ? 'status-live' : 'status-ended'}>
                            {isActive ? 'Active' : 'Ended'}
                          </span>
                          <span className="mono">{session.srcIp}</span>
                          <span className="mono">({session.username || 'unauthenticated'})</span>
                        </div>
                        <span className={`sev-${sev.tier}`}>{sev.word}</span>
                      </div>

                      <div className="v2-ledger-meta">
                        <span className="mono">{session.commandCount ?? 0} cmds</span>
                        <span className="mono">{formatShortDateTime(session.startedAt)}</span>
                      </div>

                      {techs.length > 0 ? (
                        <div className="v2-ledger-techs">
                          {techs.slice(0, 4).map((t) => (
                            <span key={t} className="v2-tech-tag">
                              {t}
                            </span>
                          ))}
                          {techs.length > 4 ? (
                            <span className="v2-tech-tag">+{techs.length - 4}</span>
                          ) : null}
                        </div>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="v2-inspector-col" aria-label="Selected session inspector">
            {selectedSession ? (
              <>
                <div className="v2-inspector-bar">
                  <div>
                    <div className="label-small">Selected session</div>
                    <div className="transcript-title mono">
                      {selectedSession.srcIp} ({selectedSession.username || 'unauthenticated'})
                    </div>
                  </div>
                  <Link
                    to={`/sessions/${encodeURIComponent(selectedSession.sessionId)}`}
                    className="text-link"
                  >
                    Open session detail
                  </Link>
                </div>

                {selectedSession.profile ? (
                  <div className="v2-profile-strip">
                    <span>
                      <strong>{selectedSession.profile.level}</strong> — {selectedSession.profile.intent}
                    </span>
                    <Link
                      to={`/sessions/${encodeURIComponent(selectedSession.sessionId)}`}
                      className="text-link"
                    >
                      Read profile
                    </Link>
                  </div>
                ) : null}

                <div className="v2-inspector-subbar">
                  <div className="v2-segmented" role="group" aria-label="Transcript event filter">
                    {[
                      { label: 'All events', value: 'all' },
                      { label: 'Commands', value: 'commands' },
                      { label: 'High', value: 'high' },
                      { label: 'IOCs', value: 'iocs' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`v2-seg-btn${eventFilter === opt.value ? ' is-active' : ''}`}
                        onClick={() => setEventFilter(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="v2-text-btn"
                    onClick={() => setAutoScroll((prev) => !prev)}
                  >
                    Auto-scroll: {autoScroll ? 'On' : 'Off'}
                  </button>
                </div>

                {(selectedSession.techniques || []).length > 0 ? (
                  <div className="v2-inspector-subbar">
                    <div className="v2-ledger-techs">
                      {selectedSession.techniques.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className={`v2-tech-tag-btn${techFilter === t ? ' is-active' : ''}`}
                          onClick={() => setTechFilter((prev) => (prev === t ? '' : t))}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {detailLoading ? (
                  <LoadingLine label="Loading transcript" />
                ) : (
                  <Transcript
                    events={filteredEvents}
                    username={selectedSession.username || 'root'}
                    freshKeys={freshKeys}
                    autoScroll={autoScroll}
                    emptyMessage="No events match the active transcript filter."
                  />
                )}
              </>
            ) : (
              <p className="empty-state">Select a session from the ledger to inspect its transcript.</p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

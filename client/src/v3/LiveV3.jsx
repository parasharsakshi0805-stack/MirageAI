import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  ArrowsClockwise,
  ArrowSquareOut,
  Broadcast,
  Clock,
  Detective,
  GlobeHemisphereWest,
  Pulse,
  ShieldCheck,
  ShieldWarning,
  Terminal,
  TerminalWindow,
  User,
  X,
} from '@phosphor-icons/react';
import {
  clearToken,
  fetchSessionDetail,
  fetchSessions,
  fetchStats,
  UnauthorizedError,
} from '../lib/api.js';
import { formatShortDateTime, getSeverityInfo } from '../lib/format.js';
import { normalizeTacticName } from '../lib/tactics.js';
import { Transcript } from '../components/Transcript.jsx';
import { LoadingLine } from '../components/Wordmark.jsx';
import { CadenceAreaChart, TacticProportionChart } from './ChartsV3.jsx';

export function LiveV3() {
  const navigate = useNavigate();
  const { socketTick } = useOutletContext() || {};
  const [searchParams] = useSearchParams();

  const [stats, setStats] = useState({
    totalSessions: 0,
    activeSessions: 0,
    totalCommands: 0,
    distinctSourceIps: 0,
    techniqueFrequency: [],
    commandsPerHour: [],
  });
  const [sessions, setSessions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [minSeverity, setMinSeverity] = useState(1);
  const [selectedTactic, setSelectedTactic] = useState('');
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

  // Live Socket.io updates — updates sessions, transcript, and all charts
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
        setStats((prev) => {
          const nextHours = (prev.commandsPerHour || []).map((b, i, arr) =>
            i === arr.length - 1 ? { ...b, count: (b.count || 0) + 1 } : b
          );
          return {
            ...prev,
            totalCommands: prev.totalCommands + 1,
            commandsPerHour: nextHours,
          };
        });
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

      fetchStats().then(setStats).catch(() => {});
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
    } else if (type === 'session:profile') {
      setSessions((prev) =>
        prev.map((s) =>
          s.sessionId === payload.sessionId ? { ...s, profile: payload.profile } : s
        )
      );
    }
  }, [socketTick]);

  // Map technique IDs to canonical tactic for interactive tactic filtering
  const techToTactic = useMemo(() => {
    const map = new Map();
    for (const item of stats.techniqueFrequency || []) {
      map.set(item.techniqueId, normalizeTacticName(item.tactic));
    }
    return map;
  }, [stats.techniqueFrequency]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if ((s.maxSeverity || 1) < minSeverity) return false;
      if (selectedTactic) {
        const matchesTactic = (s.techniques || []).some(
          (tid) => techToTactic.get(tid) === selectedTactic
        );
        if (!matchesTactic) return false;
      }
      if (!q) return true;
      const techs = (s.techniques || []).join(' ').toLowerCase();
      return (
        (s.srcIp || '').toLowerCase().includes(q) ||
        (s.username || '').toLowerCase().includes(q) ||
        techs.includes(q)
      );
    });
  }, [sessions, minSeverity, selectedTactic, techToTactic, searchQuery]);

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
      <div className="v3-page-head">
        <h1 className="page-title">Live sessions</h1>
        <span className="label-small">
          {filteredSessions.length} of {sessions.length} sessions
        </span>
      </div>

      <section className="v3-live-hero" aria-label="Telemetry overview and live charts">
        <div className="v3-kpi-grid">
          <div className="v3-kpi-cell">
            <div className="v3-kpi-num">{stats.totalSessions}</div>
            <div className="label-small v3-label-icon">
              <TerminalWindow size={14} className="v3-icon" aria-hidden="true" />
              <span>Sessions</span>
            </div>
          </div>
          <div className="v3-kpi-cell">
            <div className={`v3-kpi-num${stats.activeSessions > 0 ? ' is-signal' : ''}`}>
              {stats.activeSessions}
            </div>
            <div className="label-small v3-label-icon">
              <Broadcast size={14} className="v3-icon" aria-hidden="true" />
              <span>Active now</span>
            </div>
          </div>
          <div className="v3-kpi-cell">
            <div className="v3-kpi-num">{stats.totalCommands}</div>
            <div className="label-small v3-label-icon">
              <Terminal size={14} className="v3-icon" aria-hidden="true" />
              <span>Commands</span>
            </div>
          </div>
          <div className="v3-kpi-cell">
            <div className="v3-kpi-num">{stats.distinctSourceIps}</div>
            <div className="label-small v3-label-icon">
              <GlobeHemisphereWest size={14} className="v3-icon" aria-hidden="true" />
              <span>Source IPs</span>
            </div>
          </div>
        </div>

        <div className="v3-hero-charts">
          <CadenceAreaChart buckets={stats.commandsPerHour} />
          <TacticProportionChart
            techniqueFrequency={stats.techniqueFrequency}
            selectedTactic={selectedTactic}
            onSelectTactic={setSelectedTactic}
          />
        </div>
      </section>

      <div className="v3-controls-bar">
        <div className="v3-controls-groups">
          <div className="v3-segmented" role="group" aria-label="Session status filter">
            {[
              { label: 'All', value: '' },
              { label: 'Active', value: 'active' },
              { label: 'Ended', value: 'ended' },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                className={`v3-seg-btn${statusFilter === item.value ? ' is-active' : ''}`}
                onClick={() => setStatusFilter(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="v3-segmented" role="group" aria-label="Minimum severity filter">
            {[
              { label: 'All severities', value: 1 },
              { label: 'Medium+', value: 3 },
              { label: 'High only', value: 4 },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                className={`v3-seg-btn${minSeverity === item.value ? ' is-active' : ''}`}
                onClick={() => setMinSeverity(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {selectedTactic ? (
            <button
              type="button"
              className="btn btn-secondary v3-btn-icon"
              onClick={() => setSelectedTactic('')}
            >
              <X size={14} className="v3-icon" aria-hidden="true" />
              <span>Clear tactic: {selectedTactic}</span>
            </button>
          ) : null}
        </div>

        <div className="v3-search-wrap">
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
              className="btn btn-secondary v3-btn-icon"
              onClick={() => setSearchQuery('')}
            >
              <X size={14} className="v3-icon" aria-hidden="true" />
              <span>Clear</span>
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
        <div className="v3-live-split">
          <section aria-label="Sessions ledger">
            <ul className="v3-ledger-list">
              {filteredSessions.map((session, idx) => {
                const isSelected = session.sessionId === selectedId;
                const isActive = session.status === 'active';
                const sev = getSeverityInfo(session.maxSeverity);
                const techs = session.techniques || [];

                return (
                  <li key={session.sessionId} className="v3-ledger-item">
                    <button
                      type="button"
                      className={`v3-ledger-btn${isSelected ? ' is-selected' : ''}`}
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => handleSelectSession(session)}
                      onKeyDown={(e) => handleLedgerKeyDown(e, idx)}
                    >
                      <div className="v3-ledger-top">
                        <div className="v3-ledger-main">
                          <span className={`v3-inline-label ${isActive ? 'status-live' : 'status-ended'}`}>
                            {isActive ? (
                              <Pulse size={13} className="v3-icon" aria-hidden="true" />
                            ) : (
                              <Clock size={13} className="v3-icon" aria-hidden="true" />
                            )}
                            <span>{isActive ? 'Active' : 'Ended'}</span>
                          </span>
                          <span className="mono">{session.srcIp}</span>
                          <span className="mono v3-inline-label">
                            <User size={12} className="v3-icon" aria-hidden="true" />
                            <span>{session.username || 'unauthenticated'}</span>
                          </span>
                        </div>
                        <span className={`v3-sev-pill v3-inline-label is-${sev.tier}`}>
                          {sev.tier === 'low' ? (
                            <ShieldCheck size={12} className="v3-icon" aria-hidden="true" />
                          ) : (
                            <ShieldWarning size={12} className="v3-icon" aria-hidden="true" />
                          )}
                          <span>{sev.word}</span>
                        </span>
                      </div>

                      <div className="v3-ledger-meta">
                        <span className="mono">{session.commandCount ?? 0} cmds</span>
                        <span className="mono">{formatShortDateTime(session.startedAt)}</span>
                      </div>

                      {techs.length > 0 ? (
                        <div className="v3-ledger-techs">
                          {techs.slice(0, 4).map((t) => (
                            <span key={t} className="v3-tech-tag">
                              {t}
                            </span>
                          ))}
                          {techs.length > 4 ? (
                            <span className="v3-tech-tag">+{techs.length - 4}</span>
                          ) : null}
                        </div>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="v3-inspector-col" aria-label="Selected session inspector">
            {selectedSession ? (
              <>
                <div className="v3-inspector-bar">
                  <div>
                    <div className="label-small">Selected session</div>
                    <div className="transcript-title mono">
                      {selectedSession.srcIp} ({selectedSession.username || 'unauthenticated'})
                    </div>
                  </div>
                  <Link
                    to={`/sessions/${encodeURIComponent(selectedSession.sessionId)}`}
                    className="text-link v3-inline-label"
                  >
                    <span>Open session detail</span>
                    <ArrowSquareOut size={15} className="v3-icon" aria-hidden="true" />
                  </Link>
                </div>

                {selectedSession.profile ? (
                  <div className="v3-profile-strip">
                    <span className="v3-inline-label">
                      <Detective size={16} className="v3-icon" aria-hidden="true" />
                      <span>
                        <strong>{selectedSession.profile.level}</strong> — {selectedSession.profile.intent}
                      </span>
                    </span>
                    <Link
                      to={`/sessions/${encodeURIComponent(selectedSession.sessionId)}`}
                      className="text-link v3-inline-label"
                    >
                      <span>Read profile</span>
                      <ArrowSquareOut size={14} className="v3-icon" aria-hidden="true" />
                    </Link>
                  </div>
                ) : null}

                <div className="v3-inspector-subbar">
                  <div className="v3-segmented" role="group" aria-label="Transcript event filter">
                    {[
                      { label: 'All events', value: 'all' },
                      { label: 'Commands', value: 'commands' },
                      { label: 'High', value: 'high' },
                      { label: 'IOCs', value: 'iocs' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`v3-seg-btn${eventFilter === opt.value ? ' is-active' : ''}`}
                        onClick={() => setEventFilter(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="v3-text-btn"
                    onClick={() => setAutoScroll((prev) => !prev)}
                  >
                    <ArrowsClockwise size={14} className="v3-icon" aria-hidden="true" />
                    <span>Auto-scroll: {autoScroll ? 'On' : 'Off'}</span>
                  </button>
                </div>

                {(selectedSession.techniques || []).length > 0 ? (
                  <div className="v3-inspector-subbar">
                    <div className="v3-ledger-techs">
                      {selectedSession.techniques.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className={`v3-tech-tag-btn${techFilter === t ? ' is-active' : ''}`}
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
                    showIcons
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

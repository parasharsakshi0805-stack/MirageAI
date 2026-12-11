import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  clearToken,
  fetchSessionDetail,
  fetchSessions,
  fetchStats,
  getToken,
  UnauthorizedError,
} from '../lib/api.js';
import { connectSocket } from '../lib/socket.js';
import { SessionTable } from '../components/SessionTable.jsx';
import { Transcript } from '../components/Transcript.jsx';
import { LoadingLine } from '../components/Wordmark.jsx';

export function Live() {
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalSessions: 0,
    activeSessions: 0,
    totalCommands: 0,
    distinctSourceIps: 0,
  });
  const [sessions, setSessions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const selectedIdRef = useRef('');
  selectedIdRef.current = selectedId;
  const [selectedEvents, setSelectedEvents] = useState([]);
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

  useEffect(() => {
    const token = getToken();
    if (!token) return undefined;

    const socket = connectSocket(token);

    socket.on('session:start', (newSession) => {
      setSessions((prev) => {
        if (prev.some((s) => s.sessionId === newSession.sessionId)) return prev;
        return [newSession, ...prev];
      });
      setStats((prev) => ({
        ...prev,
        totalSessions: prev.totalSessions + 1,
        activeSessions: prev.activeSessions + 1,
      }));
      fetchStats().then(setStats).catch(() => {});
      setSelectedId((prevSelected) => {
        if (!prevSelected) {
          setSelectedEvents([]);
          return newSession.sessionId;
        }
        return prevSelected;
      });
    });

    socket.on('event:new', (ev) => {
      if (ev.type === 'command') {
        setStats((prev) => ({
          ...prev,
          totalCommands: prev.totalCommands + 1,
        }));
        setSessions((prev) =>
          prev.map((s) =>
            s.sessionId === ev.sessionId
              ? { ...s, commandCount: (s.commandCount || 0) + 1 }
              : s
          )
        );
      } else if (ev.type === 'auth' && ev.output === 'Accepted password') {
        const acceptedUser = ev.credentials?.username || '';
        if (acceptedUser) {
          setSessions((prev) =>
            prev.map((s) =>
              s.sessionId === ev.sessionId ? { ...s, username: acceptedUser } : s
            )
          );
        }
      }

      setSelectedId((currentSelected) => {
        if (currentSelected === ev.sessionId) {
          const key = ev._id || `${ev.sessionId}-${ev.seq}`;
          setFreshKeys((prev) => {
            const next = new Set(prev);
            next.add(key);
            return next;
          });
          setSelectedEvents((prev) => {
            if (prev.some((item) => item.seq === ev.seq && item.sessionId === ev.sessionId)) {
              return prev;
            }
            return [...prev, ev];
          });
        }
        return currentSelected;
      });
    });

    socket.on('event:classified', (updatedEv) => {
      const sev = updatedEv.classification?.severity || 1;
      const techId = updatedEv.classification?.techniqueId;

      setSessions((prev) =>
        prev.map((s) => {
          if (s.sessionId !== updatedEv.sessionId) return s;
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

      setSelectedId((currentSelected) => {
        if (currentSelected === updatedEv.sessionId) {
          setSelectedEvents((prev) =>
            prev.map((item) =>
              item.seq === updatedEv.seq ? { ...item, classification: updatedEv.classification } : item
            )
          );
        }
        return currentSelected;
      });
    });

    socket.on('session:end', (endedSession) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.sessionId === endedSession.sessionId
            ? { ...s, status: 'ended', endedAt: endedSession.endedAt }
            : s
        )
      );
      setStats((prev) => ({
        ...prev,
        activeSessions: Math.max(0, prev.activeSessions - 1),
      }));
    });

    socket.on('session:profile', (profiledSession) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.sessionId === profiledSession.sessionId
            ? { ...s, profile: profiledSession.profile }
            : s
        )
      );
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleSelectSession = (session) => {
    if (window.matchMedia('(max-width: 767px)').matches) {
      navigate(`/sessions/${encodeURIComponent(session.sessionId)}`);
      return;
    }
    setSelectedId(session.sessionId);
    loadSelectedSession(session.sessionId);
  };

  const selectedSession = sessions.find((s) => s.sessionId === selectedId) || null;

  return (
    <main className="page-container">
      <h1 className="page-title">Live sessions</h1>

      <section className="stats-strip" aria-label="Session totals">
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
      </section>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <LoadingLine label="Loading sessions" />
      ) : (
        <div className="live-columns">
          <section className="live-sessions-col" aria-label="Sessions">
            <div className="filter-tabs" role="group" aria-label="Filter sessions by status">
              <button
                type="button"
                className={`filter-tab${statusFilter === '' ? ' is-active' : ''}`}
                onClick={() => setStatusFilter('')}
              >
                All
              </button>
              <button
                type="button"
                className={`filter-tab${statusFilter === 'active' ? ' is-active' : ''}`}
                onClick={() => setStatusFilter('active')}
              >
                Active
              </button>
              <button
                type="button"
                className={`filter-tab${statusFilter === 'ended' ? ' is-active' : ''}`}
                onClick={() => setStatusFilter('ended')}
              >
                Ended
              </button>
            </div>
            <SessionTable
              sessions={sessions}
              selectedSessionId={selectedId}
              onSelectSession={handleSelectSession}
            />
          </section>

          <section className="live-transcript-col" aria-label="Selected session transcript">
            {selectedSession ? (
              <>
                <div className="transcript-header">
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
                {detailLoading ? (
                  <LoadingLine label="Loading transcript" />
                ) : (
                  <Transcript
                    events={selectedEvents}
                    username={selectedSession.username || 'root'}
                    freshKeys={freshKeys}
                  />
                )}
              </>
            ) : (
              <p className="empty-state">Select a session to inspect its transcript.</p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

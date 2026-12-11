import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  clearToken,
  fetchSessionDetail,
  getToken,
  regenerateProfile,
  UnauthorizedError,
} from '../lib/api.js';
import { connectSocket } from '../lib/socket.js';
import { formatTimestamp } from '../lib/format.js';
import { Transcript } from '../components/Transcript.jsx';
import { LoadingLine } from '../components/Wordmark.jsx';

export function SessionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [regenLoading, setRegenLoading] = useState(false);
  const [error, setError] = useState('');

  const [replaying, setReplaying] = useState(false);
  const [replayedEvents, setReplayedEvents] = useState([]);
  const [freshKeys, setFreshKeys] = useState(() => new Set());
  const replayTimerRef = useRef(null);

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
        const data = await fetchSessionDetail(id);
        if (cancelled) return;
        setSession(data.session);
        setEvents(data.events || []);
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
  }, [id, handleAuthError]);

  useEffect(() => {
    const token = getToken();
    if (!token || !id) return undefined;

    const socket = connectSocket(token);

    socket.on('event:new', (ev) => {
      if (ev.sessionId !== id) return;
      const key = ev._id || `${ev.sessionId}-${ev.seq}`;
      setFreshKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      setEvents((prev) => {
        if (prev.some((item) => item.seq === ev.seq)) return prev;
        return [...prev, ev];
      });
    });

    socket.on('event:classified', (updatedEv) => {
      if (updatedEv.sessionId !== id) return;
      setEvents((prev) =>
        prev.map((item) =>
          item.seq === updatedEv.seq
            ? { ...item, classification: updatedEv.classification }
            : item
        )
      );
    });

    socket.on('session:end', (endedSession) => {
      if (endedSession.sessionId !== id) return;
      setSession((prev) => (prev ? { ...prev, status: 'ended', endedAt: endedSession.endedAt } : prev));
    });

    socket.on('session:profile', (profiledSession) => {
      if (profiledSession.sessionId !== id) return;
      setSession((prev) => (prev ? { ...prev, profile: profiledSession.profile } : prev));
    });

    return () => {
      socket.disconnect();
    };
  }, [id]);

  useEffect(() => {
    return () => {
      if (replayTimerRef.current) {
        clearTimeout(replayTimerRef.current);
      }
    };
  }, []);

  const stopReplay = () => {
    if (replayTimerRef.current) {
      clearTimeout(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    setReplaying(false);
  };

  const startReplay = () => {
    if (events.length === 0) return;
    stopReplay();
    setReplaying(true);
    setReplayedEvents([]);
    setFreshKeys(new Set());

    let idx = 0;

    const step = () => {
      const current = events[idx];
      const key = current._id || `${current.sessionId}-${current.seq}`;
      setFreshKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      setReplayedEvents((prev) => [...prev, current]);

      idx += 1;
      if (idx >= events.length) {
        replayTimerRef.current = null;
        setReplaying(false);
        return;
      }

      const prevTs = new Date(current.ts).getTime();
      const nextTs = new Date(events[idx].ts).getTime();
      const rawGap = Number.isFinite(nextTs - prevTs) ? nextTs - prevTs : 400;
      const delay = Math.min(Math.max(rawGap, 150), 2000);
      replayTimerRef.current = setTimeout(step, delay);
    };

    replayTimerRef.current = setTimeout(step, 150);
  };

  const handleRegenerateProfile = async () => {
    setRegenLoading(true);
    setError('');
    try {
      const res = await regenerateProfile(id);
      if (res.session) {
        setSession(res.session);
      }
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message);
      }
    } finally {
      setRegenLoading(false);
    }
  };

  if (loading) {
    return (
      <main className="page-container">
        <Link to="/live" className="back-link">
          Back to sessions
        </Link>
        <LoadingLine label="Loading session" />
      </main>
    );
  }

  if (!session) {
    return (
      <main className="page-container">
        <Link to="/live" className="back-link">
          Back to sessions
        </Link>
        <h1 className="page-title">Session not found</h1>
        {error ? (
          <p className="error-text" role="alert">
            {error}
          </p>
        ) : null}
      </main>
    );
  }

  const profile = session.profile;

  return (
    <main className="page-container">
      <Link to="/live" className="back-link">
        Back to sessions
      </Link>

      <h1 className="page-title">
        <span className="mono">{session.srcIp}</span> — {formatTimestamp(session.startedAt)}
      </h1>

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      <section className="detail-section" aria-label="Attacker profile">
        <div className="section-bar">
          <h2 className="section-heading">Attacker profile</h2>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleRegenerateProfile}
            disabled={regenLoading}
          >
            {regenLoading ? 'Regenerating' : 'Regenerate profile'}
          </button>
        </div>

        {profile ? (
          <div className="profile-block">
            <p className="profile-paragraph">
              <span className="label-small profile-label">Level</span>
              <span>{profile.level}</span>
            </p>
            <p className="profile-paragraph">
              <span className="label-small profile-label">Intent</span>
              <span>{profile.intent}</span>
            </p>
            <p className="profile-paragraph">
              <span className="label-small profile-label">What happened</span>
              <span>{profile.narrative}</span>
            </p>
            <div className="profile-actions-wrap">
              <div className="label-small">Recommended actions</div>
              <ol className="profile-actions-list">
                {(profile.actions || []).map((action, index) => (
                  <li key={index}>{action}</li>
                ))}
              </ol>
            </div>
          </div>
        ) : (
          <p className="empty-state">
            Profile is generated automatically when the session ends. Use Regenerate profile after disconnect to build one manually.
          </p>
        )}
      </section>

      <section className="detail-section" aria-label="Session transcript">
        <div className="section-bar">
          <h2 className="section-heading">
            Transcript{replaying ? ` (${replayedEvents.length} / ${events.length})` : ''}
          </h2>
          {replaying ? (
            <button type="button" className="btn btn-secondary" onClick={stopReplay}>
              Stop replay
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={startReplay}
              disabled={events.length === 0}
            >
              Replay session
            </button>
          )}
        </div>

        <Transcript
          events={replaying || replayedEvents.length > 0 ? replayedEvents : events}
          username={session.username || 'root'}
          freshKeys={freshKeys}
        />
      </section>
    </main>
  );
}

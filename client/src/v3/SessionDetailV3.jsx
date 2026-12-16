import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import {
  clearToken,
  fetchSessionDetail,
  regenerateProfile,
  UnauthorizedError,
} from '../lib/api.js';
import { formatTimestamp, getSeverityInfo } from '../lib/format.js';
import { Transcript } from '../components/Transcript.jsx';
import { LoadingLine } from '../components/Wordmark.jsx';
import { SessionTimelineChart } from './ChartsV3.jsx';

export function SessionDetailV3() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { socketTick } = useOutletContext() || {};

  const [session, setSession] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [regenLoading, setRegenLoading] = useState(false);
  const [error, setError] = useState('');

  const [replayMode, setReplayMode] = useState(false);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const [replayCount, setReplayCount] = useState(0);
  const [freshKeys, setFreshKeys] = useState(() => new Set());
  const replayTimerRef = useRef(null);
  const replaySpeedRef = useRef(replaySpeed);
  replaySpeedRef.current = replaySpeed;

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
    if (!socketTick || !id) return;
    const { type, payload } = socketTick;

    if (type === 'event:new' && payload.sessionId === id) {
      const key = payload._id || `${payload.sessionId}-${payload.seq}`;
      setFreshKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
      setEvents((prev) => {
        if (prev.some((item) => item.seq === payload.seq)) return prev;
        return [...prev, payload];
      });
      if (payload.type === 'command') {
        setSession((prev) =>
          prev ? { ...prev, commandCount: (prev.commandCount || 0) + 1 } : prev
        );
      }
    } else if (type === 'event:classified' && payload.sessionId === id) {
      const sev = payload.classification?.severity || 1;
      const tid = payload.classification?.techniqueId;
      setEvents((prev) =>
        prev.map((item) =>
          item.seq === payload.seq
            ? { ...item, classification: payload.classification }
            : item
        )
      );
      setSession((prev) => {
        if (!prev) return prev;
        const nextTechs =
          tid && !(prev.techniques || []).includes(tid)
            ? [...(prev.techniques || []), tid]
            : prev.techniques || [];
        return {
          ...prev,
          maxSeverity: Math.max(prev.maxSeverity || 1, sev),
          techniques: nextTechs,
        };
      });
    } else if (type === 'session:end' && payload.sessionId === id) {
      setSession((prev) =>
        prev ? { ...prev, status: 'ended', endedAt: payload.endedAt } : prev
      );
    } else if (type === 'session:profile' && payload.sessionId === id) {
      setSession((prev) =>
        prev ? { ...prev, profile: payload.profile } : prev
      );
    }
  }, [socketTick, id]);

  useEffect(() => {
    return () => {
      if (replayTimerRef.current) {
        clearTimeout(replayTimerRef.current);
      }
    };
  }, []);

  const clearReplayTimer = () => {
    if (replayTimerRef.current) {
      clearTimeout(replayTimerRef.current);
      replayTimerRef.current = null;
    }
  };

  const scheduleNextStep = useCallback(
    (currentCount) => {
      clearReplayTimer();
      if (currentCount >= events.length) {
        setReplayPlaying(false);
        return;
      }

      const prevEvent = events[currentCount - 1];
      const nextEvent = events[currentCount];
      const prevTs = prevEvent ? new Date(prevEvent.ts).getTime() : 0;
      const nextTs = nextEvent ? new Date(nextEvent.ts).getTime() : 0;
      const rawGap = prevEvent && Number.isFinite(nextTs - prevTs) ? nextTs - prevTs : 400;
      const capped = Math.min(Math.max(rawGap, 150), 2000);
      const delay = Math.max(80, Math.round(capped / replaySpeedRef.current));

      replayTimerRef.current = setTimeout(() => {
        const nextCount = currentCount + 1;
        const target = events[nextCount - 1];
        if (target) {
          const key = target._id || `${target.sessionId}-${target.seq}`;
          setFreshKeys((prev) => {
            const next = new Set(prev);
            next.add(key);
            return next;
          });
        }
        setReplayCount(nextCount);
        scheduleNextStep(nextCount);
      }, delay);
    },
    [events]
  );

  const startReplay = () => {
    if (events.length === 0) return;
    clearReplayTimer();
    setReplayMode(true);
    setReplayPlaying(true);
    setFreshKeys(new Set());

    const startFrom = replayMode && replayCount > 0 && replayCount < events.length ? replayCount : 0;
    if (startFrom === 0) {
      const first = events[0];
      const key = first._id || `${first.sessionId}-${first.seq}`;
      setFreshKeys(new Set([key]));
      setReplayCount(1);
      scheduleNextStep(1);
    } else {
      scheduleNextStep(startFrom);
    }
  };

  const pauseReplay = () => {
    clearReplayTimer();
    setReplayPlaying(false);
  };

  const stopReplay = () => {
    clearReplayTimer();
    setReplayPlaying(false);
    setReplayMode(false);
    setReplayCount(0);
    setFreshKeys(new Set());
  };

  const scrubTo = (count) => {
    clearReplayTimer();
    setReplayPlaying(false);
    setReplayMode(true);
    setReplayCount(Math.min(Math.max(count, 1), events.length));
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

  const sessionIocs = useMemo(() => {
    const map = new Map();
    for (const ev of events) {
      for (const ioc of ev.iocs || []) {
        const key = `${ioc.type}:${ioc.value}`;
        map.set(key, {
          ...ioc,
          count: (map.get(key)?.count || 0) + 1,
        });
      }
    }
    return Array.from(map.values());
  }, [events]);

  const authAttempts = useMemo(() => {
    return events.filter((ev) => ev.type === 'auth');
  }, [events]);

  if (loading) {
    return (
      <main>
        <Link to="/live" className="back-link">
          Back to sessions
        </Link>
        <LoadingLine label="Loading session" />
      </main>
    );
  }

  if (!session) {
    return (
      <main>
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
  const sev = getSeverityInfo(session.maxSeverity);
  const displayedEvents = replayMode ? events.slice(0, replayCount) : events;

  return (
    <main>
      <Link to="/live" className="back-link">
        Back to sessions
      </Link>

      <h1 className="page-title">
        <span className="mono">{session.srcIp}</span> — {formatTimestamp(session.startedAt)}
      </h1>

      <section className="v3-meta-strip" aria-label="Session metadata">
        <div className="v3-meta-cell">
          <span className="label-small">Status</span>
          <span className={session.status === 'active' ? 'status-live' : 'status-ended'}>
            {session.status === 'active' ? 'Active' : 'Ended'}
          </span>
        </div>
        <div className="v3-meta-cell">
          <span className="label-small">User</span>
          <span className="mono">{session.username || '—'}</span>
        </div>
        <div className="v3-meta-cell">
          <span className="label-small">Commands</span>
          <span className="mono">{session.commandCount ?? 0}</span>
        </div>
        <div className="v3-meta-cell">
          <span className="label-small">Highest severity</span>
          <span className={`v3-sev-pill is-${sev.tier}`}>{sev.word}</span>
        </div>
        <div className="v3-meta-cell">
          <span className="label-small">Techniques</span>
          <span className="mono">{(session.techniques || []).length}</span>
        </div>
        <div className="v3-meta-cell">
          <span className="label-small">Client</span>
          <span className="mono">{session.clientVersion || '—'}</span>
        </div>
      </section>

      <SessionTimelineChart
        events={events}
        activeStepCount={replayMode ? replayCount : 0}
        onSelectStep={scrubTo}
      />

      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      <div className="v3-detail-grid">
        <aside className="v3-dossier-col" aria-label="Attacker dossier">
          <div className={`v3-dossier-card${sev.tier === 'high' ? ' is-high' : ''}`}>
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
                Profile is generated when the session ends. Use Regenerate profile after disconnect to build one manually.
              </p>
            )}
          </div>

          <div className="v3-dossier-sub">
            <span className="label-small">Observed indicators ({sessionIocs.length})</span>
            {sessionIocs.length === 0 ? (
              <p className="empty-state">No external indicators in this session.</p>
            ) : (
              <ul className="v3-plain-list">
                {sessionIocs.map((ioc) => (
                  <li key={`${ioc.type}:${ioc.value}`}>
                    <span className="mono">{ioc.value}</span>
                    <span className={`v3-ioc-badge is-${ioc.type}`}>
                      {ioc.type} · {ioc.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="v3-dossier-sub">
            <span className="label-small">Credentials tried ({authAttempts.length})</span>
            {authAttempts.length === 0 ? (
              <p className="empty-state">No password attempts recorded.</p>
            ) : (
              <ul className="v3-plain-list">
                {authAttempts.map((ev) => (
                  <li key={ev.seq}>
                    <span className="mono">
                      {ev.credentials?.username || '—'} / {ev.credentials?.password || '(empty)'}
                    </span>
                    <span className="label-small">{ev.output}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <section className="v3-replay-col" aria-label="Session transcript and replay">
          <div className="v3-replay-controls">
            <h2 className="section-heading" style={{ marginRight: 'auto' }}>
              Transcript{replayMode ? ` (${replayCount} / ${events.length})` : ''}
            </h2>

            <div className="v3-segmented" role="group" aria-label="Replay speed">
              {[1, 2, 4].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className={`v3-seg-btn${replaySpeed === spd ? ' is-active' : ''}`}
                  onClick={() => setReplaySpeed(spd)}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {replayPlaying ? (
              <button type="button" className="btn btn-secondary" onClick={pauseReplay}>
                Pause replay
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={startReplay}
                disabled={events.length === 0}
              >
                {replayMode && replayCount > 0 && replayCount < events.length
                  ? 'Resume replay'
                  : 'Replay session'}
              </button>
            )}

            {replayMode ? (
              <button type="button" className="btn btn-secondary" onClick={stopReplay}>
                Show all
              </button>
            ) : null}
          </div>

          {events.length > 0 ? (
            <div className="v3-replay-scrubber">
              <button
                type="button"
                className="v3-text-btn"
                disabled={(replayMode ? replayCount : events.length) <= 1}
                onClick={() => scrubTo((replayMode ? replayCount : events.length) - 1)}
              >
                Prev step
              </button>
              <input
                type="range"
                className="v3-range"
                aria-label="Scrub transcript step"
                min={1}
                max={events.length}
                value={replayMode ? replayCount : events.length}
                onChange={(e) => scrubTo(Number(e.target.value))}
              />
              <button
                type="button"
                className="v3-text-btn"
                disabled={!replayMode || replayCount >= events.length}
                onClick={() => scrubTo(replayCount + 1)}
              >
                Next step
              </button>
            </div>
          ) : null}

          <Transcript
            events={displayedEvents}
            username={session.username || 'root'}
            freshKeys={freshKeys}
          />
        </section>
      </div>
    </main>
  );
}

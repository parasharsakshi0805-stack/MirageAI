import { useEffect, useRef, useState } from 'react';
import {
  CaretDown,
  CaretRight,
  Key,
  PlugsConnected,
  ShieldCheck,
  ShieldWarning,
  Terminal,
} from '@phosphor-icons/react';
import { getSeverityInfo } from '../lib/format.js';

export function Transcript({
  events,
  username = 'root',
  freshKeys,
  autoScroll = true,
  showIcons = false,
  emptyMessage = 'No commands recorded in this session yet.',
}) {
  const containerRef = useRef(null);
  const userScrolledUpRef = useRef(false);
  const [expandedKeys, setExpandedKeys] = useState(() => new Set());

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    userScrolledUpRef.current = distanceFromBottom > 32;
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !autoScroll || userScrolledUpRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [events.length, autoScroll]);

  const toggleExpand = (key) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  if (!events || events.length === 0) {
    return (
      <div className="transcript-surface">
        <p className="empty-state">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="transcript-surface"
      onScroll={handleScroll}
    >
      <div className="transcript-list">
        {events.map((ev) => {
          const rowKey = ev._id || `${ev.sessionId}-${ev.seq}`;
          const isFresh = freshKeys ? freshKeys.has(rowKey) || freshKeys.has(ev.seq) : false;
          const isExpanded = expandedKeys.has(rowKey);
          const cls = ev.classification;
          const sev = cls ? getSeverityInfo(cls.severity) : null;

          if (ev.type === 'auth') {
            return (
              <div
                key={rowKey}
                className={`transcript-row${isFresh ? ' is-fresh' : ''}`}
              >
                <div className="transcript-row-head">
                  <div className="transcript-cmd">
                    {showIcons ? (
                      <Key
                        weight="duotone"
                        size={14}
                        className="v3-inline-icon"
                        aria-hidden="true"
                      />
                    ) : null}
                    [auth] {ev.credentials?.username || 'unknown'}:
                    {ev.credentials?.password ?? ''} — {ev.output}
                  </div>
                  {cls ? (
                    <div className="transcript-meta">
                      <span className="mono">{cls.techniqueId}</span>
                      <span>{cls.techniqueName}</span>
                      <span className={`sev-${sev.tier}`}>{sev.word}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          }

          if (ev.type === 'disconnect') {
            return (
              <div
                key={rowKey}
                className={`transcript-row${isFresh ? ' is-fresh' : ''}`}
              >
                <div className="transcript-row-head">
                  <div className="transcript-cmd transcript-output">
                    {showIcons ? (
                      <PlugsConnected
                        weight="duotone"
                        size={14}
                        className="v3-inline-icon"
                        aria-hidden="true"
                      />
                    ) : null}
                    [disconnect] session ended
                  </div>
                </div>
              </div>
            );
          }

          const hasDetails = Boolean(cls?.rationale || (ev.iocs && ev.iocs.length > 0));

          return (
            <div
              key={rowKey}
              className={`transcript-row${hasDetails ? ' is-interactive' : ''}${isExpanded ? ' is-expanded' : ''}${isFresh ? ' is-fresh' : ''}`}
            >
              <div
                className="transcript-row-head"
                role={hasDetails ? 'button' : undefined}
                tabIndex={hasDetails ? 0 : undefined}
                aria-expanded={hasDetails ? isExpanded : undefined}
                onClick={hasDetails ? () => toggleExpand(rowKey) : undefined}
                onKeyDown={
                  hasDetails
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleExpand(rowKey);
                        }
                      }
                    : undefined
                }
              >
                <div className="transcript-cmd">
                  {showIcons ? (
                    <Terminal
                      weight="duotone"
                      size={14}
                      className="v3-inline-icon"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="transcript-prompt">{username || 'root'}@prod-db-02:~$ </span>
                  <span>{ev.command}</span>
                </div>
                <div className="transcript-meta">
                  {cls ? (
                    <>
                      <span className="mono">{cls.techniqueId}</span>
                      <span>{cls.techniqueName}</span>
                      <span className={`sev-${sev.tier} v3-inline-label`}>
                        {showIcons ? (
                          sev.tier === 'low' ? (
                            <ShieldCheck weight="duotone" size={13} aria-hidden="true" />
                          ) : (
                            <ShieldWarning weight="duotone" size={13} aria-hidden="true" />
                          )
                        ) : null}
                        <span>{sev.word}</span>
                      </span>
                    </>
                  ) : (
                    <span className="sev-low">Classifying</span>
                  )}
                  {showIcons && hasDetails ? (
                    isExpanded ? (
                      <CaretDown weight="duotone" size={13} aria-hidden="true" />
                    ) : (
                      <CaretRight weight="duotone" size={13} aria-hidden="true" />
                    )
                  ) : null}
                </div>
              </div>

              {ev.output ? (
                <pre className="transcript-output">{ev.output}</pre>
              ) : null}

              {isExpanded && hasDetails ? (
                <div className="transcript-details">
                  {cls?.rationale ? (
                    <div className="transcript-detail-line">
                      <span className="label-small">Rationale</span>
                      <span>
                        {cls.rationale} ({cls.tactic}, {cls.source})
                      </span>
                    </div>
                  ) : null}
                  {ev.iocs && ev.iocs.length > 0 ? (
                    <div className="transcript-detail-line">
                      <span className="label-small">Indicators</span>
                      <span className="mono">
                        {ev.iocs.map((ioc) => `${ioc.type}: ${ioc.value}`).join(', ')}
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

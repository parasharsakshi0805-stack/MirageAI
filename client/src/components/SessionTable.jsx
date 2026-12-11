import { formatShortDateTime, getSeverityInfo } from '../lib/format.js';

export function SessionTable({ sessions, selectedSessionId, onSelectSession }) {
  if (!sessions || sessions.length === 0) {
    return (
      <p className="empty-state">
        No sessions yet. Connect with <code>ssh root@localhost -p 2222</code> and type any password twice.
      </p>
    );
  }

  return (
    <table className="ruled-table sessions-table">
      <thead>
        <tr>
          <th scope="col">Status</th>
          <th scope="col">Source IP</th>
          <th scope="col">User</th>
          <th scope="col">Commands</th>
          <th scope="col">Highest severity</th>
          <th scope="col">Started</th>
        </tr>
      </thead>
      <tbody>
        {sessions.map((session) => {
          const isSelected = session.sessionId === selectedSessionId;
          const isActive = session.status === 'active';
          const sev = getSeverityInfo(session.maxSeverity);

          return (
            <tr
              key={session.sessionId}
              className={`session-row${isSelected ? ' is-selected' : ''}`}
              tabIndex={0}
              aria-selected={isSelected}
              onClick={() => onSelectSession(session)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectSession(session);
                }
              }}
            >
              <td data-label="Status">
                <span className={isActive ? 'status-live' : 'status-ended'}>
                  {isActive ? 'Active' : 'Ended'}
                </span>
              </td>
              <td data-label="Source IP" className="mono">
                {session.srcIp}
              </td>
              <td data-label="User" className="mono">
                {session.username || '—'}
              </td>
              <td data-label="Commands" className="mono num-cell">
                {session.commandCount ?? 0}
              </td>
              <td data-label="Highest severity">
                <span className={`sev-${sev.tier}`}>{sev.word}</span>
              </td>
              <td data-label="Started" className="mono">
                {formatShortDateTime(session.startedAt)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

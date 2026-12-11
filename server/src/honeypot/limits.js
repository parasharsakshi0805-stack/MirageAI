export const LIMITS = {
  MAX_SESSION_MS: 15 * 60 * 1000,
  MAX_COMMANDS: 200,
  MAX_LINE_LENGTH: 1024,
  MAX_CONCURRENT_SESSIONS: 20,
  MAX_SESSIONS_PER_IP: 3,
};

const activeSessions = new Map();

export function canAcceptSession(srcIp) {
  if (activeSessions.size >= LIMITS.MAX_CONCURRENT_SESSIONS) {
    return { allowed: false, reason: 'Maximum concurrent sessions reached' };
  }

  let ipCount = 0;
  for (const session of activeSessions.values()) {
    if (session.srcIp === srcIp) {
      ipCount += 1;
    }
  }

  if (ipCount >= LIMITS.MAX_SESSIONS_PER_IP) {
    return { allowed: false, reason: 'Maximum concurrent sessions per IP reached' };
  }

  return { allowed: true };
}

export function registerSession(sessionId, srcIp) {
  activeSessions.set(sessionId, {
    srcIp,
    startedAt: Date.now(),
  });
}

export function unregisterSession(sessionId) {
  activeSessions.delete(sessionId);
}

export function getActiveSessionCount() {
  return activeSessions.size;
}

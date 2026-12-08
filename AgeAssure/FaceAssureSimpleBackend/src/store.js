const MAX_AGE_MS = 60 * 60 * 1000; // keep sessions for an hour

/** Minimal in-memory session store keyed by `jti`. Fine for demos, not for production. */
class SessionStore {
  constructor() {
    this.sessions = new Map();
  }

  create(jti) {
    this.prune();
    const session = { id: jti, status: 'pending', createdAt: Date.now(), result: null };
    this.sessions.set(jti, session);
    return session;
  }

  get(jti) {
    return this.sessions.get(jti) || null;
  }

  complete(jti, result) {
    const session = this.get(jti);
    if (!session) return null;
    session.status = 'complete';
    session.completedAt = Date.now();
    session.result = result;
    return session;
  }

  prune() {
    const cutoff = Date.now() - MAX_AGE_MS;
    for (const [id, session] of this.sessions) {
      if (session.createdAt < cutoff) this.sessions.delete(id);
    }
  }
}

module.exports = { SessionStore };

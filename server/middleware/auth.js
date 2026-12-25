import crypto from 'node:crypto';

export function createSession(db, userId, impersonatedBy = null, impersonationReason = null) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, impersonated_by, impersonation_reason, expires_at) VALUES (?, ?, ?, ?, ?)').run(
    token, userId, impersonatedBy, impersonationReason, expiresAt
  );
  return { token, expiresAt };
}

export function isBrokerScoped(role) {
  return role === 'BROKER_MANAGER' || role === 'BROKER_AGENT';
}

export function requireAuth(db) {
  return (req, res, next) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : req.headers['x-session-token'];
    if (!token) return res.status(401).json({ error: 'Authentication required' });

    const session = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
    if (!session || new Date(session.expires_at) < new Date()) {
      return res.status(401).json({ error: 'Session invalid or expired' });
    }

    const user = db.prepare(`
      SELECT u.id, u.email, u.name, u.name_ar, u.role, u.agency_id, u.mfa_enabled,
             a.name as agency_name, a.name_ar as agency_name_ar, a.type as agency_type, a.commission_rate_pct
      FROM users u LEFT JOIN agencies a ON u.agency_id = a.id
      WHERE u.id = ?
    `).get(session.user_id);

    if (!user) return res.status(401).json({ error: 'User not found' });

    req.user = {
      ...user,
      impersonatedBy: session.impersonated_by,
      impersonationReason: session.impersonation_reason,
      token
    };
    // Row-level scoping injected automatically for broker & agent roles
    req.scopeAgencyId = isBrokerScoped(user.role) ? user.agency_id : null;
    next();
  };
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role(s): ${allowedRoles.join(', ')}. Current role: ${req.user.role}.`
      });
    }
    next();
  };
}

export function assertAgencyAccess(req, res, targetAgencyId) {
  if (req.scopeAgencyId && targetAgencyId && req.scopeAgencyId !== targetAgencyId) {
    res.status(403).json({
      error: 'Row-level broker segregation enforced: you cannot access another broker or agent\'s records.'
    });
    return false;
  }
  return true;
}

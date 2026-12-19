import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/auth-security.ts';
import { getOrCreateFirebaseUser, getUserById } from '../db/queries.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  username: string;
  email: string;
  authProvider: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export const SESSION_COOKIE_NAME = 'soundsync_session';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function getCookieValue(req: Request, name: string): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key === name) {
      try {
        return decodeURIComponent(pair.slice(eqIndex + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!forwardedHost) return false;
  try {
    return new URL(origin).host.toLowerCase() === forwardedHost;
  } catch {
    return false;
  }
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

async function resolveAuthUser(
  req: Request,
): Promise<{ user: AuthenticatedUser; viaCookie: boolean } | null> {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let viaCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim() || null;
  } else {
    token = getCookieValue(req, SESSION_COOKIE_NAME);
    viaCookie = Boolean(token);
  }

  if (!token) return null;

  if (token.startsWith('ss.')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    const dbUser = await getUserById(payload.userId);
    if (!dbUser || dbUser.uid !== payload.uid) return null;
    return {
      viaCookie,
      user: {
        id: dbUser.id,
        uid: dbUser.uid,
        username: dbUser.username,
        email: dbUser.email,
        authProvider: dbUser.authProvider,
      },
    };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email ?? '';
    const displayName = decoded.name || (email ? email.split('@')[0] : 'Listener');
    const dbUser = await getOrCreateFirebaseUser(decoded.uid, email, displayName);
    return {
      viaCookie,
      user: {
        id: dbUser.id,
        uid: dbUser.uid,
        username: dbUser.username,
        email: dbUser.email,
        authProvider: dbUser.authProvider,
      },
    };
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const resolved = await resolveAuthUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Authentication required. Please log in.' });
      return;
    }
    if (
      resolved.viaCookie &&
      MUTATING_METHODS.has(req.method.toUpperCase()) &&
      !isSameOriginOrCustomHeader(req)
    ) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }
    req.authUser = resolved.user;
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(500).json({ error: 'Authentication check failed.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const resolved = await resolveAuthUser(req);
    if (resolved) {
      req.authUser = resolved.user;
    }
  } catch {
    // Ignore optional auth failures so public catalog still loads
  }
  next();
};

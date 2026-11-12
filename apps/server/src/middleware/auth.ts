import jwt from 'jsonwebtoken';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config';
import { prisma } from '../config/prisma';

export interface AuthedIdentity {
  userId: string;
  role: 'USER' | 'ADMIN';
}

interface MajorJwtClaims extends jwt.JwtPayload {
  sub?: string;
  userId?: string;
  role?: 'USER' | 'ADMIN';
  tv?: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    identity?: AuthedIdentity;
    sessionChecked?: boolean;
  }
}

function claimsFromRequest(req: FastifyRequest): MajorJwtClaims | null {
  const token = bearerToken(req) ?? cookieToken(req);
  if (!token) return null;

  try {
    return jwt.verify(token, config.jwtSecret, {
      algorithms: ['HS256'],
    }) as MajorJwtClaims;
  } catch {
    return null;
  }
}

export function registerSessionGuard(app: FastifyInstance) {
  app.addHook('onRequest', async (req) => {
    if (req.method === 'OPTIONS') return;

    req.sessionChecked = true;

    const claims = claimsFromRequest(req);
    if (!claims) return;

    const userId = claims.userId ?? claims.sub;
    if (!userId) return;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { tokenVersion: true, role: true },
    });
    if (!user) return;
    if ((claims.tv ?? 0) !== user.tokenVersion) {
      req.log.info({ userId }, 'token rejected — superseded by a newer tokenVersion');
      return;
    }

    req.identity = { userId, role: user.role === 'ADMIN' ? 'ADMIN' : 'USER' };
  });
}

const SESSION_COOKIE = 'token';

function bearerToken(req: FastifyRequest): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function cookieToken(req: FastifyRequest): string | null {
  const header = req.headers.cookie;
  if (!header) return null;

  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== SESSION_COOKIE) continue;

    try {
      return decodeURIComponent(part.slice(eq + 1).trim()) || null;
    } catch {
      return null;
    }
  }
  return null;
}

export function identityFromRequest(req: FastifyRequest): AuthedIdentity | null {
  if (req.sessionChecked) return req.identity ?? null;

  const claims = claimsFromRequest(req);
  const userId = claims?.userId ?? claims?.sub;
  if (!claims || !userId) return null;

  return { userId, role: claims.role === 'ADMIN' ? 'ADMIN' : 'USER' };
}

const ADMIN_SESSION_SECRET = `${config.jwtSecret}:admin-session`;
export const ADMIN_SESSION_HEADER = 'x-admin-session';
export const ADMIN_SESSION_TTL_SECONDS = 2 * 60 * 60;
export const STEP_UP_WINDOW_SECONDS = 5 * 60;

export function signAdminSession(userId: string, tokenVersion: number): string {
  return jwt.sign({ purpose: 'admin', tv: tokenVersion }, ADMIN_SESSION_SECRET, {
    algorithm: 'HS256',
    expiresIn: ADMIN_SESSION_TTL_SECONDS,
    subject: userId,
  });
}

interface AdminSessionClaims {
  userId: string;
  tv: number;
  verifiedAt: number;
}

function adminSessionFromRequest(req: FastifyRequest): AdminSessionClaims | null {
  const raw = req.headers[ADMIN_SESSION_HEADER];
  const token = typeof raw === 'string' ? raw.trim() : '';
  if (!token) return null;

  try {
    const claims = jwt.verify(token, ADMIN_SESSION_SECRET, {
      algorithms: ['HS256'],
    }) as jwt.JwtPayload;
    if (claims.purpose !== 'admin' || typeof claims.sub !== 'string') return null;
    if (typeof claims.tv !== 'number' || typeof claims.iat !== 'number') return null;
    return { userId: claims.sub, tv: claims.tv, verifiedAt: claims.iat };
  } catch {
    return null;
  }
}

type AdminCheck =
  | { ok: true; identity: AuthedIdentity; verifiedAt: number }
  | { ok: false; status: number; error: string; message: string };

export async function checkAdminSession(req: FastifyRequest): Promise<AdminCheck> {
  const identity = identityFromRequest(req);
  if (!identity) {
    return { ok: false, status: 401, error: 'unauthorized', message: 'Sign in first.' };
  }

  const user = await prisma.user.findUnique({
    where: { id: identity.userId },
    select: { role: true, tokenVersion: true, totpEnabled: true, deletedAt: true },
  });
  if (!user || user.deletedAt || user.role !== 'ADMIN') {
    req.log.warn({ userId: identity.userId }, 'non-admin blocked from admin route');
    return { ok: false, status: 403, error: 'forbidden', message: 'This account is not an administrator.' };
  }
  if (!user.totpEnabled && !config.adminTotpDisabled) {
    return {
      ok: false,
      status: 403,
      error: 'totp_required',
      message: 'Turn on two-factor sign-in for this account before using the admin panel.',
    };
  }

  const session = adminSessionFromRequest(req);
  if (!session || session.userId !== identity.userId || session.tv !== user.tokenVersion) {
    return {
      ok: false,
      status: 401,
      error: 'admin_session_required',
      message: 'Enter your authenticator code to open the admin panel.',
    };
  }

  return { ok: true, identity: { userId: identity.userId, role: 'ADMIN' }, verifiedAt: session.verifiedAt };
}

async function guardAdmin(req: FastifyRequest, reply: FastifyReply, freshWithinSeconds: number | null) {
  const check = await checkAdminSession(req);
  if (!check.ok) {
    await reply.code(check.status).send({ error: check.error, message: check.message });
    return reply;
  }

  if (
    freshWithinSeconds !== null &&
    !config.adminTotpDisabled &&
    Date.now() / 1000 - check.verifiedAt > freshWithinSeconds
  ) {
    await reply.code(403).send({
      error: 'step_up_required',
      message: 'Confirm this action with a fresh authenticator code.',
    });
    return reply;
  }

  req.identity = check.identity;
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  return guardAdmin(req, reply, null);
}

export async function requireFreshAdmin(req: FastifyRequest, reply: FastifyReply) {
  return guardAdmin(req, reply, STEP_UP_WINDOW_SECONDS);
}

/** Resolves the signed-in user's id, or sends 401 and returns null. */
export function requireUser(req: FastifyRequest, reply: FastifyReply): string | null {
  const identity = identityFromRequest(req);
  if (!identity) {
    void reply.code(401).send({ error: 'unauthorized' });
    return null;
  }
  return identity.userId;
}

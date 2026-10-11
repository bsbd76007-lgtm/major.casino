import { jwtVerify } from 'jose';
import type { NextResponse } from 'next/server';

export const SESSION_COOKIE = 'token';

export const ADMIN_SESSION_COOKIE = 'admin_session';

export const ADMIN_SESSION_HEADER = 'x-admin-session';

export interface AdminClaims {
  userId: string;
  role: 'USER' | 'ADMIN';
  exp?: number;
}

export type SessionResult =
  | { status: 'valid'; claims: AdminClaims }
  | { status: 'anonymous' }
  | { status: 'invalid' }
  | { status: 'forbidden'; claims: AdminClaims }
  | { status: 'misconfigured' };

function secretKey(suffix = ''): Uint8Array | null {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) return null;
  return new TextEncoder().encode(`${secret}${suffix}`);
}

export async function verifySession(
  token: string | undefined | null
): Promise<SessionResult> {
  const key = secretKey();
  if (!key) return { status: 'misconfigured' };
  if (!token) return { status: 'anonymous' };

  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
    });

    const userId =
      typeof payload.userId === 'string'
        ? payload.userId
        : typeof payload.sub === 'string'
          ? payload.sub
          : null;
    if (!userId) return { status: 'invalid' };

    const claims: AdminClaims = {
      userId,
      role: payload.role === 'ADMIN' ? 'ADMIN' : 'USER',
      exp: typeof payload.exp === 'number' ? payload.exp : undefined,
    };

    if (claims.role !== 'ADMIN') return { status: 'forbidden', claims };

    return { status: 'valid', claims };
  } catch {
    return { status: 'invalid' };
  }
}

export async function verifyAdminSession(
  token: string | undefined | null,
  userId: string
): Promise<{ expiresAt: number } | null> {
  const key = secretKey(':admin-session');
  if (!key || !token) return null;

  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
    if (payload.purpose !== 'admin' || payload.sub !== userId || typeof payload.exp !== 'number') {
      return null;
    }
    return { expiresAt: payload.exp * 1000 };
  } catch {
    return null;
  }
}

export function setAdminSessionCookie(response: NextResponse, token: string, expiresAt: string) {
  response.cookies.set({
    name: ADMIN_SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: new Date(expiresAt),
  });
}

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import {
  ADMIN_SESSION_COOKIE,
  SESSION_COOKIE,
  setAdminSessionCookie,
  verifyAdminSession,
  verifySession,
} from '@/lib/adminAuth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const result = await verifySession(token);

  if (result.status === 'valid' || result.status === 'forbidden') {
    const admin =
      result.status === 'valid'
        ? await verifyAdminSession(jar.get(ADMIN_SESSION_COOKIE)?.value, result.claims.userId)
        : null;
    return NextResponse.json({
      user: { id: result.claims.userId, role: result.claims.role },
      adminSessionExpiresAt: admin?.expiresAt ?? null,
    });
  }

  const response = NextResponse.json({ user: null, reason: result.status });

  if (result.status === 'invalid') {
    response.cookies.delete(SESSION_COOKIE);
    response.cookies.delete(ADMIN_SESSION_COOKIE);
  }

  return response;
}

export async function POST(request: Request) {
  const noSession = (reason: string) => NextResponse.json({ user: null, reason });

  let token: unknown;
  let adminSession: unknown;
  try {
    ({ token, adminSession } = (await request.json()) as { token?: unknown; adminSession?: unknown });
  } catch {
    return noSession('invalid_body');
  }

  if (typeof token !== 'string' || token.length === 0) {
    return noSession('token_required');
  }

  const result = await verifySession(token);
  if (result.status === 'misconfigured') {
    return NextResponse.json({ error: 'server_misconfigured' }, { status: 500 });
  }
  if (result.status !== 'valid' && result.status !== 'forbidden') {
    return noSession(result.status);
  }

  const response = NextResponse.json({
    user: { id: result.claims.userId, role: result.claims.role },
    role: result.claims.role,
    userId: result.claims.userId,
  });

  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    ...(result.claims.exp
      ? { expires: new Date(result.claims.exp * 1000) }
      : { maxAge: 60 * 60 }),
  });

  const admin =
    result.status === 'valid' && typeof adminSession === 'string'
      ? await verifyAdminSession(adminSession, result.claims.userId)
      : null;
  if (admin && typeof adminSession === 'string') {
    setAdminSessionCookie(response, adminSession, new Date(admin.expiresAt).toISOString());
  } else {
    response.cookies.delete(ADMIN_SESSION_COOKIE);
  }

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE);
  response.cookies.delete(ADMIN_SESSION_COOKIE);
  return response;
}

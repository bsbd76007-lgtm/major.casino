import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_HEADER,
  SESSION_COOKIE,
  setAdminSessionCookie,
  verifySession,
} from '@/lib/adminAuth';
import { API_URL } from '@/lib/endpoints';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const API_BASE = API_URL;

const ALLOWED: Array<{ pattern: RegExp; upstream?: (suffix: string) => string }> = [
  { pattern: /^session$/ },
  { pattern: /^users$/ },
  { pattern: /^users\/[A-Za-z0-9_-]+$/ },
  { pattern: /^users\/[A-Za-z0-9_-]+\/balance$/ },
  { pattern: /^users\/[A-Za-z0-9_-]+\/role$/ },
  { pattern: /^users\/[A-Za-z0-9_-]+\/freeze$/ },
  { pattern: /^users\/[A-Za-z0-9_-]+\/revshare$/ },
  { pattern: /^transactions$/ },
  { pattern: /^metrics$/ },
  { pattern: /^game-analytics$/ },
  { pattern: /^withdrawals$/ },
  { pattern: /^withdrawals\/[A-Za-z0-9_-]+$/ },
  { pattern: /^withdrawals\/[A-Za-z0-9_-]+\/(approve|reject)$/ },
  { pattern: /^risk$/ },
  { pattern: /^audit-logs$/ },
  { pattern: /^liquidity(\/reserve)?$/ },
  { pattern: /^draws$/ },
  { pattern: /^promocodes(\/[A-Za-z0-9_-]+)?$/ },
  { pattern: /^tournaments(\/[A-Za-z0-9_-]+)?$/ },
  { pattern: /^bonuses(\/[A-Za-z0-9_-]+)?$/ },
  { pattern: /^games(\/[A-Z_]+)?$/ },
  { pattern: /^support\/(tickets|message|close)$/, upstream: (suffix) => `/api/${suffix}` },
];

function bearer(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

async function forward(request: Request, path: string[], method: string) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? bearer(request);

  const session = await verifySession(token);
  if (session.status !== 'valid') {
    return NextResponse.json(
      { error: 'unauthorized', detail: `No valid admin session (${session.status}).` },
      { status: 401 }
    );
  }

  const suffix = path.join('/');
  const route = ALLOWED.find(({ pattern }) => pattern.test(suffix));
  if (!route) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const opening = suffix === 'session';
  if (opening && method !== 'POST') {
    return NextResponse.json({ error: 'method_not_allowed' }, { status: 405 });
  }

  const search = new URL(request.url).search;
  const body =
    method === 'GET' || method === 'DELETE' ? undefined : await request.text();
  const adminSession = jar.get(ADMIN_SESSION_COOKIE)?.value;

  try {
    const upstream = await fetch(`${API_BASE}${route.upstream?.(suffix) ?? `/api/admin/${suffix}`}${search}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(adminSession && !opening ? { [ADMIN_SESSION_HEADER]: adminSession } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body,
      cache: 'no-store',
    });

    const text = await upstream.text();

    if (opening && upstream.ok) {
      return openedSession(text);
    }

    return new NextResponse(text, {
      status: upstream.status,
      headers: {
        'content-type': upstream.headers.get('content-type') ?? 'application/json',
        'cache-control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'upstream_unreachable', detail: `Could not reach ${API_BASE}` },
      { status: 502 }
    );
  }
}

function openedSession(text: string) {
  let parsed: { adminSession?: unknown; expiresAt?: unknown } = {};
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
  }
  if (typeof parsed.adminSession !== 'string' || typeof parsed.expiresAt !== 'string') {
    return NextResponse.json({ error: 'upstream_invalid' }, { status: 502 });
  }

  const response = NextResponse.json(
    { expiresAt: parsed.expiresAt },
    { headers: { 'cache-control': 'no-store' } }
  );
  setAdminSessionCookie(response, parsed.adminSession, parsed.expiresAt);
  return response;
}

export async function GET(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await ctx.params).path, 'GET');
}
export async function POST(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await ctx.params).path, 'POST');
}
export async function PUT(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await ctx.params).path, 'PUT');
}
export async function PATCH(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await ctx.params).path, 'PATCH');
}
export async function DELETE(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return forward(request, (await ctx.params).path, 'DELETE');
}

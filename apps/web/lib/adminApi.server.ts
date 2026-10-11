import { cookies } from 'next/headers';

import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_HEADER, SESSION_COOKIE } from '@/lib/adminAuth';

export async function adminRequestHeaders(): Promise<Record<string, string> | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  const adminSession = jar.get(ADMIN_SESSION_COOKIE)?.value;
  if (adminSession) headers[ADMIN_SESSION_HEADER] = adminSession;
  return headers;
}

import type { ReactNode } from 'react';
import { cookies } from 'next/headers';

import { AdminGate, type GateUser } from '@/app/admin/AdminGate';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminHeader } from '@/components/admin/AdminHeader';

import {
  ADMIN_SESSION_COOKIE,
  SESSION_COOKIE,
  verifyAdminSession,
  verifySession,
} from '@/lib/adminAuth';

import '@/app/admin/admin.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Major Casino | Admin',
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const session = await verifySession(jar.get(SESSION_COOKIE)?.value);

  const serverUser: GateUser | null =
    session.status === 'valid' || session.status === 'forbidden'
      ? { id: session.claims.userId, role: session.claims.role }
      : null;
  const adminSession =
    session.status === 'valid'
      ? await verifyAdminSession(jar.get(ADMIN_SESSION_COOKIE)?.value, session.claims.userId)
      : null;

  return (
    <AdminGate serverUser={serverUser} serverUnlockedUntil={adminSession?.expiresAt ?? null}>
      <div className="admin">
        <AdminSidebar adminId={serverUser?.id} />
        <div className="admin__body">
          <AdminHeader adminId={serverUser?.id} />
          <main className="admin__main">{children}</main>
        </div>
      </div>
    </AdminGate>
  );
}

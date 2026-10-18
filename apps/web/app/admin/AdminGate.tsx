'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import {
  ADMIN_LOCK_EVENT,
  ADMIN_STEP_UP_EVENT,
  openAdminSession,
  type StepUpRequest,
} from '@/lib/adminClient';
import { readStoredToken } from '@/lib/token';

export interface GateUser {
  id: string;
  role: 'USER' | 'ADMIN';
}

type Phase =
  | { state: 'checking'; notice?: string | null }
  | { state: 'locked'; user: GateUser; notice: string | null }
  | { state: 'allowed'; user: GateUser; until: number }
  | { state: 'denied'; user: GateUser | null };

const AdminSessionContext = createContext<GateUser | null>(null);

export function useAdminSession(): GateUser | null {
  return useContext(AdminSessionContext);
}

function decodeToken(token: string | null): GateUser | null {
  if (!token) return null;
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;

    const json = JSON.parse(
      atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    ) as Record<string, unknown>;

    const id =
      typeof json.userId === 'string'
        ? json.userId
        : typeof json.sub === 'string'
          ? json.sub
          : null;
    if (!id) return null;

    if (typeof json.exp === 'number' && json.exp * 1000 <= Date.now()) return null;

    return { id, role: json.role === 'ADMIN' ? 'ADMIN' : 'USER' };
  } catch {
    return null;
  }
}

function UnlockForm({
  submitLabel,
  onUnlocked,
  onCancel,
}: {
  submitLabel: string;
  onUnlocked: (expiresAt: number) => void;
  onCancel?: () => void;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true);
    setError(null);
    const result = await openAdminSession(code.trim());
    setBusy(false);
    if (result.ok) {
      onUnlocked(result.expiresAt);
      return;
    }
    setCode('');
    setError(
      result.error === 'totp_required'
        ? 'This admin account has no authenticator app yet. Turn on two-factor sign-in under Account → Security, then come back.'
        : result.message
    );
  };

  return (
    <form className="admin-gate__form" onSubmit={submit}>
      <input
        className="admin-gate__input"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={9}
        placeholder="000000"
        aria-label="Authenticator code or backup code"
      />
      {error && (
        <p className="admin-gate__error" role="alert">
          {error}
        </p>
      )}
      <div className="admin-gate__actions">
        <button type="submit" className="admin-gate__btn" disabled={busy || !code.trim()}>
          {busy ? 'Checking…' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="admin-gate__btn admin-gate__btn--quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function StepUpDialog() {
  const [pending, setPending] = useState<StepUpRequest['resolve'][]>([]);

  useEffect(() => {
    const onRequest = (event: Event) => {
      const { resolve } = (event as CustomEvent<StepUpRequest>).detail;
      setPending((queue) => [...queue, resolve]);
    };
    window.addEventListener(ADMIN_STEP_UP_EVENT, onRequest);
    return () => window.removeEventListener(ADMIN_STEP_UP_EVENT, onRequest);
  }, []);

  if (pending.length === 0) return null;

  const settle = (confirmed: boolean) => {
    pending.forEach((resolve) => resolve(confirmed));
    setPending([]);
  };

  return (
    <div className="admin-stepup" role="dialog" aria-modal="true" aria-labelledby="admin-stepup-title">
      <div className="admin-stepup__card">
        <h2 id="admin-stepup-title" className="admin-gate__title admin-stepup__title">
          Confirm this action
        </h2>
        <p className="admin-gate__msg">
          Changes to balances, roles, withdrawals and risk limits need a code entered in the last
          five minutes.
        </p>
        <UnlockForm submitLabel="Confirm" onUnlocked={() => settle(true)} onCancel={() => settle(false)} />
      </div>
    </div>
  );
}

export function AdminGate({
  serverUser,
  serverUnlockedUntil,
  children,
}: {
  serverUser: GateUser | null;
  serverUnlockedUntil: number | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>(() =>
    serverUser?.role === 'ADMIN' && serverUnlockedUntil !== null && serverUnlockedUntil > Date.now()
      ? { state: 'allowed', user: serverUser, until: serverUnlockedUntil }
      : { state: 'checking' }
  );

  const checking = phase.state === 'checking';
  const checkingNotice = phase.state === 'checking' ? phase.notice ?? null : null;

  useEffect(() => {
    if (!checking) return;
    let cancelled = false;

    (async () => {
      let user: GateUser | null = null;
      let until: number | null = null;
      try {
        const response = await fetch('/api/session', { cache: 'no-store' });
        if (response.ok) {
          const body = (await response.json()) as {
            user?: GateUser | null;
            adminSessionExpiresAt?: number | null;
          };
          user = body.user ?? null;
          until = body.adminSessionExpiresAt ?? null;
        }
      } catch {
      }

      if (!user) user = decodeToken(readStoredToken());

      if (cancelled) return;
      if (user?.role !== 'ADMIN') {
        setPhase({ state: 'denied', user });
        return;
      }
      if (until !== null && until > Date.now()) {
        setPhase({ state: 'allowed', user, until });
        return;
      }

      const codeless = await openAdminSession('');
      if (cancelled) return;
      if (codeless.ok) {
        setPhase({ state: 'allowed', user, until: codeless.expiresAt });
        router.refresh();
      } else {
        setPhase({ state: 'locked', user, notice: checkingNotice });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [checking, checkingNotice, router]);

  const allowedUser = phase.state === 'allowed' ? phase.user : null;
  const allowedUntil = phase.state === 'allowed' ? phase.until : null;

  useEffect(() => {
    if (!allowedUser || allowedUntil === null) return;
    const lock = (notice: string) => setPhase({ state: 'checking', notice });
    const timer = window.setTimeout(
      () => lock('Your admin session has ended. Enter a new code to continue.'),
      Math.max(allowedUntil - Date.now(), 0)
    );
    const onLock = () => lock('Your admin session is no longer valid. Enter a new code to continue.');
    window.addEventListener(ADMIN_LOCK_EVENT, onLock);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(ADMIN_LOCK_EVENT, onLock);
    };
  }, [allowedUser, allowedUntil]);

  if (phase.state === 'checking') {
    return (
      <div className="admin-gate" role="status">
        <p className="admin-gate__msg">Checking your access…</p>
      </div>
    );
  }

  if (phase.state === 'locked') {
    const { user } = phase;
    return (
      <div className="admin-gate">
        <span className="admin-gate__brand">MAJOR</span>
        <h1 className="admin-gate__title">Confirm it’s you</h1>
        <p className="admin-gate__msg">
          {phase.notice ??
            'Enter the 6-digit code from your authenticator app, or one of your backup codes, to open the admin panel.'}
        </p>
        <UnlockForm
          submitLabel="Open admin panel"
          onUnlocked={(until) => {
            setPhase({ state: 'allowed', user, until });
            router.refresh();
          }}
        />
        <Link className="admin-gate__link" href="/games/crash">
          Back to the games
        </Link>
      </div>
    );
  }

  if (phase.state === 'denied') {
    const signedIn = phase.user !== null;

    return (
      <div className="admin-gate" role="alert">
        <span className="admin-gate__brand">MAJOR</span>
        <h1 className="admin-gate__title">Access denied</h1>
        <p className="admin-gate__msg">
          {signedIn
            ? 'This account is not an administrator. Signing in again will not change that — ask an existing administrator to grant the role.'
            : 'You are not signed in. Sign in with an administrator account to reach this area.'}
        </p>
        <div className="admin-gate__actions">
          {!signedIn && (
            <Link className="admin-gate__btn" href="/login">
              Sign in
            </Link>
          )}
          <Link className="admin-gate__btn admin-gate__btn--quiet" href="/games/crash">
            Back to the games
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AdminSessionContext.Provider value={phase.user}>
      {children}
      <StepUpDialog />
    </AdminSessionContext.Provider>
  );
}

export function AdminWhoId() {
  const user = useAdminSession();
  return <code className="adm-side__who-id">{user?.id ?? '—'}</code>;
}

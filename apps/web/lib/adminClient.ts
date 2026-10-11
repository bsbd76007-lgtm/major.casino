'use client';

import { apiFetch, ApiError } from '@/lib/api';

export const ADMIN_STEP_UP_EVENT = 'frigat:admin-step-up';

export const ADMIN_LOCK_EVENT = 'frigat:admin-lock';

export interface StepUpRequest {
  resolve: (confirmed: boolean) => void;
}

function requestStepUp(): Promise<boolean> {
  return new Promise((resolve) => {
    window.dispatchEvent(
      new CustomEvent<StepUpRequest>(ADMIN_STEP_UP_EVENT, { detail: { resolve } })
    );
  });
}

async function errorCode(response: Response): Promise<string | null> {
  const body = (await response.clone().json().catch(() => null)) as { error?: unknown } | null;
  return typeof body?.error === 'string' ? body.error : null;
}

export async function adminFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await apiFetch(path, init);
  if (response.status !== 401 && response.status !== 403) return response;

  const code = await errorCode(response);
  if (code === 'admin_session_required') {
    window.dispatchEvent(new CustomEvent(ADMIN_LOCK_EVENT));
    return response;
  }
  if (code !== 'step_up_required') return response;

  if (!(await requestStepUp())) return response;
  return apiFetch(path, init);
}

export async function adminJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await adminFetch(path, init);
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    const detail =
      (typeof body.message === 'string' && body.message) ||
      (typeof body.detail === 'string' && body.detail) ||
      (typeof body.error === 'string' && body.error) ||
      `Request failed (${response.status})`;
    throw new ApiError(response.status, detail);
  }

  return body as T;
}

export type AdminUnlockResult =
  | { ok: true; expiresAt: number }
  | { ok: false; error: string; message: string };

export async function openAdminSession(code: string): Promise<AdminUnlockResult> {
  try {
    const response = await apiFetch('/api/admin/session', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (response.ok && typeof body.expiresAt === 'string') {
      return { ok: true, expiresAt: Date.parse(body.expiresAt) };
    }
    return {
      ok: false,
      error: typeof body.error === 'string' ? body.error : 'request_failed',
      message:
        typeof body.message === 'string' ? body.message : `Request failed (${response.status}).`,
    };
  } catch {
    return { ok: false, error: 'network', message: 'Could not reach the server. Try again.' };
  }
}

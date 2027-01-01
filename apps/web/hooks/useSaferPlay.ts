'use client';

import { useCallback, useEffect, useState } from 'react';

import { useStoredToken } from '@/hooks/useStoredToken';
import { apiJson } from '@/lib/api';

export type LimitPeriod = 'day' | 'week' | 'month';
export type ExclusionLength = '24h' | '7d' | '30d' | '6m' | '1y' | 'permanent';

export interface DepositLimit {
  period: LimitPeriod;
  amount: string | null;
  remaining: string | null;
  pending: { amount: string | null; at: string } | null;
}

export interface SaferPlay {
  exclusion: { until: string | null; permanent: boolean } | null;
  limits: DepositLimit[];
}

/** The player's deposit limits and self-exclusion, as the server enforces them. */
export function useSaferPlay(enabled = true) {
  const token = useStoredToken();
  const [state, setState] = useState<SaferPlay | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await apiJson<SaferPlay>('api/account/safer-play'));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!token) setState(null);
    else if (enabled) void load();
  }, [token, enabled, load]);

  const setLimit = useCallback(async (period: LimitPeriod, amount: string | null) => {
    setState(
      await apiJson<SaferPlay>('api/account/deposit-limit', {
        method: 'PUT',
        body: JSON.stringify({ period, amount }),
      })
    );
  }, []);

  const exclude = useCallback(async (length: ExclusionLength) => {
    setState(
      await apiJson<SaferPlay>('api/account/self-exclude', {
        method: 'POST',
        body: JSON.stringify({ length }),
      })
    );
  }, []);

  return { signedIn: token !== null, state, failed, reload: load, setLimit, exclude };
}

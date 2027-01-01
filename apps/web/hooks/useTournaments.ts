'use client';

import { useEffect, useState } from 'react';

import { apiJson } from '@/lib/api';
import { API_URL } from '@/lib/token';

type Localized = { en: string; ru: string };

export interface Tournament {
  id: string;
  kind: 'leaderboard' | 'draw';
  name: Localized;
  prize: Localized;
  lede: Localized;
  winners: number;
  minWager: string;
  period: 'month' | 'quarter' | null;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  image: string | null;
}

export interface TournamentList {
  tournaments: Tournament[];
  draws: Tournament[];
}

let inFlight: Promise<TournamentList> | null = null;

// The tournaments and draws an admin has switched on; null until they load.
// Components mounting together share one request.
export function useTournaments(): TournamentList | null {
  const [list, setList] = useState<TournamentList | null>(null);
  useEffect(() => {
    let live = true;
    inFlight ??= apiJson<TournamentList>(`${API_URL}/api/tournaments`).finally(() => {
      inFlight = null;
    });
    inFlight.then((body) => live && setList(body)).catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return list;
}

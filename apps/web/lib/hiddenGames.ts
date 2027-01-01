'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { apiJson } from '@/lib/api';
import { CATALOGUE, type CatalogueEntry } from '@/lib/gameCatalogue';

// Games an admin has taken off the site. The server refuses bets on them; this
// keeps them out of every list. The last answer is remembered in the browser,
// so a hidden game does not flash up while the page loads.

const STORAGE_KEY = 'major.hiddenGames';
const NONE: readonly string[] = [];

let hidden: readonly string[] = NONE;
let started = false;
const listeners = new Set<() => void>();

const asList = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : NONE;

function set(next: readonly string[]) {
  if (next.join() === hidden.join()) return;
  hidden = next;
  listeners.forEach((notify) => notify());
}

/** Reads the list again, for example after an admin has changed it. */
export async function refreshHiddenGames(): Promise<void> {
  try {
    const list = asList((await apiJson<{ hidden: unknown }>('api/games/hidden')).hidden);
    set(list);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Keep what we have: the server still refuses bets on a hidden game.
  }
}

function start() {
  if (started) return;
  started = true;
  try {
    set(asList(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')));
  } catch {
  }
  void refreshHiddenGames();
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

const isHidden = (slug: string, list: readonly string[]) =>
  CATALOGUE.some((entry) => entry.slug === slug && list.includes(entry.engine));

/** For code outside React; components use the hooks below. */
export const isGameHidden = (slug: string) => isHidden(slug, hidden);

function useHidden(): readonly string[] {
  useEffect(start, []);
  return useSyncExternalStore(subscribe, () => hidden, () => NONE);
}

/** Tells whether a game, by its slug, is off the site. */
export function useIsGameHidden(): (slug: string) => boolean {
  const list = useHidden();
  return useMemo(() => (slug: string) => isHidden(slug, list), [list]);
}

/** The games on the site now. */
export function useCatalogue(): readonly CatalogueEntry[] {
  const list = useHidden();
  return useMemo(() => CATALOGUE.filter((entry) => !list.includes(entry.engine)), [list]);
}

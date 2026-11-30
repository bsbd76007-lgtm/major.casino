import { CATALOGUE, type GameCategory } from '@/lib/gameCatalogue';

export interface NavGame {
  slug: string;
  labelKey: string;
}

// The sidebar lists exactly the catalogue: a game added to CATALOGUE (with
// its games.<slug>.name text) shows up here and in the lobby together, with
// no second list to keep in step.
export const NAV_GAMES: readonly NavGame[] = CATALOGUE.map((entry) => ({
  slug: entry.slug,
  labelKey: `games.${entry.slug}.name`,
}));

export interface NavGroup {
  id: string;
  label: string;
  games: readonly NavGame[];
}

function gamesFor(...categories: GameCategory[]): readonly NavGame[] {
  const slugs = new Set(
    CATALOGUE.filter((entry) => entry.categories.some((c) => categories.includes(c))).map(
      (entry) => entry.slug as string
    )
  );
  return NAV_GAMES.filter((game) => slugs.has(game.slug));
}

export const NAV_GROUPS: readonly NavGroup[] = [
  { id: 'originals', label: 'Originals', games: gamesFor('instant') },
  { id: 'casino', label: 'Casino', games: gamesFor('slots', 'table') },
  { id: 'cards', label: 'Card games', games: gamesFor('cards') },
];

export type DockIconId = 'favorites' | 'casino' | 'cards' | 'support';

export interface DockItem {
  id: DockIconId;
  labelKey: string;
  category?: GameCategory;
  panel?: 'deposit' | 'support';
  href?: string;
}

export const DOCK_ITEMS: readonly DockItem[] = [
  { id: 'favorites', labelKey: 'dock.favorites', href: '/favorites' },
  { id: 'casino', labelKey: 'dock.casino', category: 'all' },
  { id: 'cards', labelKey: 'dock.cards', category: 'cards' },
  // On phones the sidebar is a drawer, so Support needs a button that is always on screen.
  { id: 'support', labelKey: 'dock.support', panel: 'support' },
];

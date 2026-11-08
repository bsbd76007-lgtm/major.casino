import { CATALOGUE, type GameCategory } from '@/lib/gameCatalogue';

export interface NavGame {
  slug: string;
  labelKey: string;
}

export const NAV_GAMES: readonly NavGame[] = [
  { slug: 'crash', labelKey: 'nav.crash' },
  { slug: 'mines', labelKey: 'nav.mines' },
  { slug: 'roulette', labelKey: 'nav.roulette' },
  { slug: 'coinflip', labelKey: 'nav.coinflip' },
  { slug: 'plinko', labelKey: 'nav.plinko' },
  { slug: 'dice', labelKey: 'nav.dice' },
  { slug: 'limbo', labelKey: 'nav.limbo' },
  { slug: 'keno', labelKey: 'nav.keno' },
  { slug: 'chicken', labelKey: 'nav.chicken' },
  { slug: 'slots', labelKey: 'nav.slots' },
  { slug: 'avia-masters', labelKey: 'nav.aviaMasters' },
  { slug: 'highway', labelKey: 'games.highway.name' },
  { slug: 'blackjack', labelKey: 'games.blackjack.name' },
  { slug: 'baccarat', labelKey: 'games.baccarat.name' },
  { slug: 'dragon-tiger', labelKey: 'games.dragon-tiger.name' },
  { slug: 'andar-bahar', labelKey: 'games.andar-bahar.name' },
  { slug: 'three-card-poker', labelKey: 'games.three-card-poker.name' },
  { slug: 'card-flip', labelKey: 'games.card-flip.name' },
];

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

export type DockIconId = 'favorites' | 'casino' | 'cards';

export interface DockItem {
  id: DockIconId;
  labelKey: string;
  category?: GameCategory;
  panel?: 'deposit';
  href?: string;
}

export const DOCK_ITEMS: readonly DockItem[] = [
  { id: 'favorites', labelKey: 'dock.favorites', href: '/favorites' },
  { id: 'casino', labelKey: 'dock.casino', category: 'all' },
  { id: 'cards', labelKey: 'dock.cards', category: 'cards' },
];

import type { ComponentType } from 'react';

import type { GameSlug } from '@/components/icons';
import {
  CardsIcon,
  DicesIcon,
  FlameIcon,
  GemIcon,
  SlotMachineIcon,
  SparklesIcon,
  TimerIcon,
  TrendingDownIcon,
  ZapIcon,
  type UiIconProps,
} from '@/components/icons/ui';
export type GameCategory =
  | 'all'
  | 'top'
  | 'slots'
  | 'jackpots'
  | 'new'
  | 'gravity'
  | 'table'
  | 'instant'
  | 'cards';

export interface CatalogueEntry {
  slug: GameSlug;
  categories: Exclude<GameCategory, 'all'>[];
  badge?: 'hot' | 'new';
  engine: GameEngineType;
}

export type GameEngineType =
  | 'CRASH'
  | 'MINES'
  | 'ROULETTE'
  | 'COINFLIP'
  | 'PLINKO'
  | 'DICE'
  | 'LIMBO'
  | 'KENO'
  | 'CHICKEN'
  | 'SLOTS'
  | 'AVIA'
  | 'BACCARAT'
  | 'DRAGON_TIGER'
  | 'ANDAR_BAHAR'
  | 'THREE_CARD_POKER'
  | 'CARD_FLIP'
  | 'BLACKJACK'
  | 'HIGHWAY';

export const CATALOGUE: readonly CatalogueEntry[] = [
  {
    slug: 'crash',
    engine: 'CRASH',
    categories: ['top', 'instant', 'gravity'],
    badge: 'hot',
  },
  {
    slug: 'mines',
    engine: 'MINES',
    categories: ['top', 'instant', 'jackpots'],
    badge: 'hot',
  },
  { slug: 'roulette', engine: 'ROULETTE', categories: ['top', 'table'] },
  { slug: 'coinflip', engine: 'COINFLIP', categories: ['instant'] },
  {
    slug: 'plinko',
    engine: 'PLINKO',
    categories: ['top', 'instant', 'gravity'],
  },
  { slug: 'dice', engine: 'DICE', categories: ['instant'] },
  {
    slug: 'limbo',
    engine: 'LIMBO',
    categories: ['new', 'instant', 'gravity', 'jackpots'],
    badge: 'new',
  },
  {
    slug: 'keno',
    engine: 'KENO',
    categories: ['new', 'table', 'jackpots'],
    badge: 'new',
  },
  {
    slug: 'chicken',
    engine: 'CHICKEN',
    categories: ['new', 'instant', 'jackpots'],
    badge: 'new',
  },
  {
    slug: 'slots',
    engine: 'SLOTS',
    categories: ['new', 'slots', 'top'],
    badge: 'new',
  },
  {
    slug: 'avia-masters',
    engine: 'AVIA',
    categories: ['new', 'instant', 'gravity'],
    badge: 'new',
  },
  { slug: 'blackjack', engine: 'BLACKJACK', categories: ['cards', 'top'], badge: 'new' },
  { slug: 'highway', engine: 'HIGHWAY', categories: ['new', 'instant', 'gravity'], badge: 'new' },
  { slug: 'baccarat', engine: 'BACCARAT', categories: ['cards'], badge: 'new' },
  { slug: 'dragon-tiger', engine: 'DRAGON_TIGER', categories: ['cards'] },
  { slug: 'andar-bahar', engine: 'ANDAR_BAHAR', categories: ['cards'] },
  { slug: 'three-card-poker', engine: 'THREE_CARD_POKER', categories: ['cards'], badge: 'new' },
  { slug: 'card-flip', engine: 'CARD_FLIP', categories: ['cards'] },
] as const;

export const SECTIONS: ReadonlyArray<{
  id: GameCategory;
  titleKey: string;
  icon: ComponentType<UiIconProps>;
}> = [
  { id: 'instant', titleKey: 'home.sections.originals', icon: SparklesIcon },
  { id: 'top', titleKey: 'home.sections.top', icon: FlameIcon },
  { id: 'new', titleKey: 'home.sections.new', icon: ZapIcon },
  { id: 'cards', titleKey: 'home.sections.cards', icon: CardsIcon },
];

export const CATEGORIES: ReadonlyArray<{
  id: GameCategory;
  labelKey: string;
  icon: ComponentType<UiIconProps>;
}> = [
  { id: 'all', labelKey: 'home.filters.all', icon: DicesIcon },
  { id: 'top', labelKey: 'home.filters.top', icon: FlameIcon },
  { id: 'slots', labelKey: 'home.filters.slots', icon: SlotMachineIcon },
  { id: 'jackpots', labelKey: 'home.filters.jackpots', icon: GemIcon },
  { id: 'new', labelKey: 'home.filters.new', icon: ZapIcon },
  { id: 'gravity', labelKey: 'home.filters.gravity', icon: TrendingDownIcon },
  { id: 'table', labelKey: 'home.filters.table', icon: CardsIcon },
  { id: 'cards', labelKey: 'home.filters.cards', icon: CardsIcon },
  { id: 'instant', labelKey: 'home.filters.instant', icon: TimerIcon },
];

export function gamesIn(category: GameCategory): readonly CatalogueEntry[] {
  if (category === 'all') return CATALOGUE;
  return CATALOGUE.filter((entry) => entry.categories.includes(category));
}

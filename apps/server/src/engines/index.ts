import * as dice from './dice.engine';
import * as coinflip from './coinflip.engine';
import * as roulette from './roulette.engine';
import * as plinko from './plinko.engine';
import * as crash from './crash.engine';
import * as mines from './mines.engine';
import * as limbo from './limbo.engine';
import * as keno from './keno.engine';
import * as slots from './slots.engine';
import * as chicken from './chicken.engine';
import * as avia from './avia.engine';
import * as cards from './cards.engine';
import * as blackjack from './blackjack.engine';
import * as highway from './highway.engine';

export { dice, coinflip, roulette, plinko, crash, mines, limbo, keno, slots, chicken, avia, cards, blackjack, highway };

import type { EngineResult, SeedContext } from '../types/engine.types';

export const INSTANT_ENGINES = {
  DICE: (p: Record<string, unknown>, s: SeedContext): EngineResult =>
    dice.play(p as unknown as dice.DiceParams, s),
  COINFLIP: (p: Record<string, unknown>, s: SeedContext): EngineResult =>
    coinflip.play(p as unknown as coinflip.CoinflipParams, s),
  ROULETTE: (p: Record<string, unknown>, s: SeedContext): EngineResult =>
    roulette.spin(p as unknown as roulette.RouletteParams, s),
  PLINKO: (p: Record<string, unknown>, s: SeedContext): EngineResult =>
    plinko.drop(p as unknown as plinko.PlinkoParams, s),
  LIMBO: (p: Record<string, unknown>, s: SeedContext): EngineResult =>
    limbo.play(p as unknown as limbo.LimboParams, s),
  KENO: (p: Record<string, unknown>, s: SeedContext): EngineResult =>
    keno.play(p as unknown as keno.KenoParams, s),
  SLOTS: (p: Record<string, unknown>, s: SeedContext): EngineResult => slots.spin(p, s),
  AVIA: (p: Record<string, unknown>, s: SeedContext): EngineResult => avia.play(p, s),
  BACCARAT: (p: Record<string, unknown>, s: SeedContext): EngineResult =>
    cards.playBaccarat(p as unknown as Parameters<typeof cards.playBaccarat>[0], s),
  DRAGON_TIGER: (p: Record<string, unknown>, s: SeedContext): EngineResult =>
    cards.playDragonTiger(p as unknown as Parameters<typeof cards.playDragonTiger>[0], s),
  ANDAR_BAHAR: (p: Record<string, unknown>, s: SeedContext): EngineResult =>
    cards.playAndarBahar(p as unknown as Parameters<typeof cards.playAndarBahar>[0], s),
  THREE_CARD_POKER: (p: Record<string, unknown>, s: SeedContext): EngineResult => cards.playThreeCard(p, s),
  CARD_FLIP: (p: Record<string, unknown>, s: SeedContext): EngineResult =>
    cards.playCardFlip(p as unknown as Parameters<typeof cards.playCardFlip>[0], s),
} as const;

export type InstantGameType = keyof typeof INSTANT_ENGINES;

export function isInstantGame(g: string): g is InstantGameType {
  return g in INSTANT_ENGINES;
}

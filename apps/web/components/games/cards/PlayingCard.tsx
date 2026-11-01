'use client';

import { cardRank, cardSuit, isRedCard, type CardSuit } from '@major/shared/cards';

// One playing card, drawn inline as SVG so its index uses the page's own
// mono face. Suits are paths, never text — suit characters fall back to
// colour emoji on some phones. `faceUp` false shows the back; flipping
// between the two is a CSS turn, see styles.ts.

const RANK_LABEL: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

export const SUIT_PATHS: Record<CardSuit, string> = {
  S: 'M12 2C8.6 6 3 9.2 3 13.4c0 3.2 3.4 4.8 6.2 2.6L8 21h8l-1.2-5c2.8 2.2 6.2.6 6.2-2.6C21 9.2 15.4 6 12 2Z',
  H: 'M12 21C7.4 16.8 2.6 13.6 2.6 8.8 2.6 5.6 5 3.4 7.8 3.4c1.8 0 3.2 1 4.2 2.6 1-1.6 2.4-2.6 4.2-2.6 2.8 0 5.2 2.2 5.2 5.4 0 4.8-4.8 8-9.4 12.2Z',
  D: 'M12 2 20 12 12 22 4 12Z',
  C: 'M12 2.4a4.4 4.4 0 0 0-3.8 6.6A4.4 4.4 0 1 0 10.4 17L9 21.6h6L13.6 17a4.4 4.4 0 1 0 2.2-8A4.4 4.4 0 0 0 12 2.4Z',
};

export function rankLabel(rank: number): string {
  return RANK_LABEL[rank] ?? String(rank);
}

export function SuitGlyph({ suit, size = 16, className }: { suit: CardSuit; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
      <path d={SUIT_PATHS[suit]} fill="currentColor" />
    </svg>
  );
}

export interface PlayingCardProps {
  card: number | null;
  faceUp: boolean;
  size?: 'sm' | 'md' | 'lg';
  // A green or red rim once the round is decided.
  tone?: 'win' | 'lose' | null;
  className?: string;
}

export function PlayingCard({ card, faceUp, size = 'md', tone = null, className }: PlayingCardProps) {
  const showFace = faceUp && card !== null;
  const suit = card !== null ? cardSuit(card) : 'S';
  const rank = card !== null ? rankLabel(cardRank(card)) : '';
  const red = card !== null && isRedCard(card);
  const classes = [
    'pcard',
    `pcard--${size}`,
    showFace ? 'pcard--up' : '',
    tone ? `pcard--${tone}` : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes} aria-label={showFace ? `${rank} of ${suit}` : 'Face-down card'} role="img">
      <span className="pcard__inner">
        <span className="pcard__back" aria-hidden="true">
          <span className="pcard__back-frame" />
        </span>
        <span className={`pcard__face${red ? ' pcard__face--red' : ''}`} aria-hidden="true">
          <span className="pcard__index">
            <b>{rank}</b>
            <SuitGlyph suit={suit} size={12} />
          </span>
          <SuitGlyph suit={suit} className="pcard__pip" size={40} />
          <span className="pcard__index pcard__index--flip">
            <b>{rank}</b>
            <SuitGlyph suit={suit} size={12} />
          </span>
        </span>
      </span>
    </span>
  );
}

export default PlayingCard;

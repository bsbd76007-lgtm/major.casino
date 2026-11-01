import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Baccarat',
  description:
    'Bet on Player, Banker or Tie — the hand closest to nine wins. Provably fair, settled on the server before the cards are turned.',
  path: '/games/baccarat',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

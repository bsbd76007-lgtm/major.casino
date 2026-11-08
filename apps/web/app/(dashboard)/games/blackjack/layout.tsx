import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Blackjack',
  description:
    'Hit, stand or double against the dealer. The deck is fixed by a provably fair seed when you bet, and settled on the server.',
  path: '/games/blackjack',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

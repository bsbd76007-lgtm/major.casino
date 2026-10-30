import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Roulette',
  description:
    'Inside bets, outside bets and everything between, on a single-zero wheel. Provably fair: the outcome is committed to a published seed hash before the round starts, so it can be verified afterwards.',
  path: '/games/roulette',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

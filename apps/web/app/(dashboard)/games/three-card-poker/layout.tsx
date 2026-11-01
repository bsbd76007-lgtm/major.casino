import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Three Card Poker',
  description:
    'Three cards, Pair Plus: a pair or better pays up to 41×. Provably fair, dealt from one shuffled deck.',
  path: '/games/three-card-poker',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

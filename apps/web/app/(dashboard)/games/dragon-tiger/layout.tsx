import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Dragon Tiger',
  description:
    'One card to Dragon, one to Tiger — call the higher card or the tie. Provably fair, settled before the cards are turned.',
  path: '/games/dragon-tiger',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

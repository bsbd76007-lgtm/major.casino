import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Card Flip',
  description:
    'Call the colour, the suit, the rank or the exact card before it turns over. Provably fair, settled before the flip.',
  path: '/games/card-flip',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

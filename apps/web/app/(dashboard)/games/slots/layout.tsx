import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Slots',
  description:
    'Five reels, five paylines and one lever. Provably fair: the outcome is committed to a published seed hash before the round starts, so it can be verified afterwards.',
  path: '/games/slots',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

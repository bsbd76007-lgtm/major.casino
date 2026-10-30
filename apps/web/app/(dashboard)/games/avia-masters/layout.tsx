import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Avia Masters',
  description:
    'Fly the deck run, collect multipliers and land before you ditch. Provably fair: the outcome is committed to a published seed hash before the round starts, so it can be verified afterwards.',
  path: '/games/avia-masters',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

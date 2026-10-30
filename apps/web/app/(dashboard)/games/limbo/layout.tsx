import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Limbo',
  description:
    'Pick a target multiplier and win if the round clears the bar. Provably fair: the outcome is committed to a published seed hash before the round starts, so it can be verified afterwards.',
  path: '/games/limbo',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

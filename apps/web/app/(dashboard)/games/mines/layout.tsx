import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Mines',
  description:
    'Pick tiles, dodge the mines and bank your multiplier before one goes off. Provably fair: the outcome is committed to a published seed hash before the round starts, so it can be verified afterwards.',
  path: '/games/mines',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Tournaments',
  description:
    'The Weekly Race: every bet scores points, and the top 100 players share a 100,000 USDT prize pool each week.',
  path: '/tournaments',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

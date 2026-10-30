import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Promotions',
  description:
    'Current bonuses, raffles and promotional offers, with the terms that apply to each.',
  path: '/promotions',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'VIP programme',
  description:
    'Wagering tiers, rakeback rates and the rewards unlocked at each level.',
  path: '/vip',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

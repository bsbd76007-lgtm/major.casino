import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Highway',
  description:
    'Six lanes and a rising multiplier: cash out before the road ends. The end of each run is fixed by a provably fair seed before the start.',
  path: '/games/highway',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

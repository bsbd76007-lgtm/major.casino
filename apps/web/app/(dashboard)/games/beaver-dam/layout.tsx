import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Beaver Dam',
  description: 'A grid slot where four beavers collect fruit and grow the dam. Provably fair, 96% RTP, max win 5,000×.',
  path: '/games/beaver-dam',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

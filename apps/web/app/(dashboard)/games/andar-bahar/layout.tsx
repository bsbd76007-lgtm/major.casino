import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Andar Bahar',
  description:
    'A joker is turned and cards fall left and right until one matches — call the side. Provably fair, settled before the deal.',
  path: '/games/andar-bahar',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

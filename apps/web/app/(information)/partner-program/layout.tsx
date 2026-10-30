import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Partner program',
  description:
    'The Major Casino affiliate programme: revenue share rates, attribution rules and payout terms.',
  path: '/partner-program',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

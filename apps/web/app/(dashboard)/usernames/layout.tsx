import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Usernames',
  description:
    'Reserve a Telegram-style @username for the upcoming Major messenger: four-character names for $75, longer ones for $50.',
  path: '/usernames',
});

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

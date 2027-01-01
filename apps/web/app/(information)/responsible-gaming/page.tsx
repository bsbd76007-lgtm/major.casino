import type { Metadata } from 'next';

import { ResponsibleGamingContent } from './ResponsibleGamingContent';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Responsible gaming',
  description:
    'Set deposit limits, take a break or exclude yourself from Major Casino, and find free, confidential help with gambling. 18+ only.',
  path: '/responsible-gaming',
});

export default function ResponsibleGamingPage() {
  return <ResponsibleGamingContent />;
}

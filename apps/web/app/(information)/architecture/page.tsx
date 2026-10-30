import type { Metadata } from 'next';

import { ArchitectureContent } from '@/app/(information)/architecture/ArchitectureContent';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'How it works',
  description:
    'How a Major Casino round is decided: committed seeds, server-side outcomes, and an exact-decimal ledger you can audit.',
  path: '/architecture',
});

export default function ArchitecturePage() {
  return <ArchitectureContent />;
}

import type { Metadata } from 'next';

import { LegalDocumentView } from '@/app/(information)/LegalDocumentView';
import { PRIVACY_POLICY } from '@/lib/legalContent';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Privacy policy',
  description:
    'What personal data Major Casino collects, the legal basis for holding it, how long it is kept, which third parties process it, and how to exercise your rights.',
  path: '/privacy',
});

export default function PrivacyPage() {
  return <LegalDocumentView document={PRIVACY_POLICY} />;
}

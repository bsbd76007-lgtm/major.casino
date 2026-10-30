import type { Metadata } from 'next';

import { RulesContent } from '@/app/(information)/rules/RulesContent';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Rules',
  description:
    'Terms of service, provably fair policy, age restriction, anti-money-laundering summary and game rules.',
  path: '/rules',
});

export default function RulesPage() {
  return <RulesContent />;
}

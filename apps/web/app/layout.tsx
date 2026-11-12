import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';
import { Providers } from '@/app/providers';
import { THEME_SCRIPT } from '@/components/providers/ThemeProvider';
import { STORAGE_MIGRATION_SCRIPT } from '@/lib/legacyStorage';
import { Footer } from '@/components/nav/Footer';
import { CloudflareGuard } from '@/components/common/CloudflareGuard';
import { CookieConsent } from '@/components/common/CookieConsent';
import { Analytics } from '@/components/common/Analytics';
import { SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),

  title: {
    default: 'Major Casino | Provably fair casino games',
    template: '%s | Major Casino',
  },
  description:
    'Provably fair casino games with verifiable outcomes. Every roll, drop and card is committed to a published seed hash before it is dealt, so any round can be checked after the fact.',
  applicationName: 'Major Casino',
  keywords: [
    'provably fair casino',
    'provably fair games',
    'crypto casino',
    'online casino',
    'crash game',
    'plinko',
    'mines',
    'dice',
    'limbo',
    'keno',
    'roulette',
    'coin flip',
    'slots',
    'chicken road',
    'avia masters',
    'verifiable outcomes',
    'Major Casino',
  ],
  authors: [{ name: 'Major Casino', url: SITE_URL }],
  creator: 'Major Casino',
  publisher: 'Major Casino',
  category: 'games',
  // No canonical here: it would be inherited by every page that does not set
  // its own and point them all at the home page. Pages set theirs through
  // pageMetadata (lib/seo.ts).
  formatDetection: { email: false, address: false, telephone: false },

  openGraph: {
    type: 'website',
    siteName: 'Major Casino',
    title: 'Major Casino | Provably fair casino games',
    description:
      'Every outcome is committed to a published seed hash before the round is dealt, so it can be verified afterwards.',
    locale: 'en_US',
    alternateLocale: ['ru_RU'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Major Casino | Provably fair casino games',
    description:
      'Every outcome is committed to a published seed hash before the round is dealt, so it can be verified afterwards.',
  },

  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
  },

  other: { rating: 'adult' },

  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large' },
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr" data-theme="dark" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: STORAGE_MIGRATION_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Providers>
          <CloudflareGuard>
            {children}
            <Footer />
            <CookieConsent />
            <Analytics />
          </CloudflareGuard>
        </Providers>
      </body>
    </html>
  );
}

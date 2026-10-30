import type { Metadata } from 'next';

import { SITE_NAME } from '@/lib/site';

// Served by app/opengraph-image.tsx; resolved against metadataBase.
const OG_IMAGE = '/opengraph-image';

// Open Graph and Twitter are replaced, not merged, when a page sets them, so
// a page that only set its canonical used to inherit the home page's og:url.
// Every indexable page builds its metadata here so the canonical, og:url and
// titles always agree on one path. The image is named explicitly: once a page
// sets its own openGraph, Next stops attaching app/opengraph-image for it.
export function pageMetadata({
  title,
  description,
  path,
  absoluteTitle = false,
}: {
  title: string;
  description: string;
  path: string;
  // The home page title already carries the brand; skip the suffix.
  absoluteTitle?: boolean;
}): Metadata {
  const fullTitle = absoluteTitle ? title : `${title} — ${SITE_NAME}`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title: fullTitle,
      description,
      url: path,
      locale: 'en_US',
      images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: SITE_NAME }],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [OG_IMAGE],
    },
  };
}

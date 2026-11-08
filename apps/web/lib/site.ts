// The one public origin every absolute URL is built from: canonical links,
// Open Graph, the sitemap, robots and JSON-LD.
//
// NEXT_PUBLIC_SITE_URL overrides it, except when it names a platform host
// (*.vercel.app, *.onrender.com). Those serve the same build but are never
// the address search engines should index — a stale dashboard variable once
// pointed every canonical at frigat-master.vercel.app — so they fall back to
// the real domain instead. VERCEL_URL is deliberately never read here.
const PRIMARY_ORIGIN = 'https://major.vin';
const PLATFORM_HOST = /\.(vercel\.app|onrender\.com)$/i;

function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return PRIMARY_ORIGIN;
  try {
    const url = new URL(raw);
    if (PLATFORM_HOST.test(url.hostname)) return PRIMARY_ORIGIN;
    return url.origin;
  } catch {
    return PRIMARY_ORIGIN;
  }
}

export const SITE_URL = resolveSiteUrl();

export const SITE_NAME = 'Major Casino';

export const SOCIAL_PROFILES = [
  'https://t.me/major_casino_telegram',
  'https://www.tiktok.com/@major_casino',
] as const;

// Social links are off for now. Set NEXT_PUBLIC_SHOW_SOCIALS=true to bring them
// all back: the footer icons and link, and the sameAs list in the JSON-LD.
export const SHOW_SOCIALS = process.env.NEXT_PUBLIC_SHOW_SOCIALS === 'true';

// The old Vercel production host. Requests for it are sent to SITE_URL.
export const LEGACY_HOST = 'frigat-master.vercel.app';

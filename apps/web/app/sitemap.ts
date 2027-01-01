import type { MetadataRoute } from 'next';

import { API_URL } from '@/lib/endpoints';
import { CATALOGUE } from '@/lib/gameCatalogue';
import { SITE_URL } from '@/lib/site';

type Entry = {
  path: string;
  priority: number;
  frequency: MetadataRoute.Sitemap[number]['changeFrequency'];
};

// Public pages only: sign-in, registration and anything behind an account
// stay out (robots.ts disallows them too).
const STATIC_PAGES: Entry[] = [
  { path: '/', priority: 1, frequency: 'daily' },
  { path: '/vip', priority: 0.7, frequency: 'weekly' },
  { path: '/bonuses', priority: 0.7, frequency: 'weekly' },
  { path: '/promotions', priority: 0.7, frequency: 'weekly' },
  { path: '/architecture', priority: 0.7, frequency: 'monthly' },
  { path: '/rules', priority: 0.5, frequency: 'monthly' },
  { path: '/responsible-gaming', priority: 0.5, frequency: 'monthly' },
  { path: '/partner-program', priority: 0.6, frequency: 'monthly' },
  { path: '/terms', priority: 0.4, frequency: 'yearly' },
  { path: '/privacy', priority: 0.4, frequency: 'yearly' },
  { path: '/refunds', priority: 0.4, frequency: 'yearly' },
];

export const revalidate = 300;

// Games an admin has taken off the site; if the API can't say, list them all.
async function hiddenGames(): Promise<string[]> {
  try {
    const response = await fetch(`${API_URL}/api/games/hidden`, { signal: AbortSignal.timeout(3000) });
    const body = (await response.json()) as { hidden?: string[] };
    return body.hidden ?? [];
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const hidden = await hiddenGames();
  const now = new Date();
  return [
    ...STATIC_PAGES.map(({ path, priority, frequency }) => ({
      url: `${SITE_URL}${path}`,
      lastModified: now,
      changeFrequency: frequency,
      priority,
    })),
    ...CATALOGUE.filter((game) => !hidden.includes(game.engine)).map((game) => ({
      url: `${SITE_URL}/games/${game.slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ];
}

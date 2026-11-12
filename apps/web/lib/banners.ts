// Slides for the home-page carousel. Each `image` is a path under
// apps/web/public; drop a file there under that name and the slide shows it.
// Until it exists the slide draws its own flat-colour card instead, so a
// missing photo never leaves a hole on the home page.
export interface Banner {
  id: string;
  image: string;
  href: string;
  // Flat fill behind the fallback card and the text plate.
  tone: string;
  // The big word set across the fallback card.
  mark: string;
  titleKey: string;
  textKey: string;
  ctaKey: string;
}

export const BANNERS: readonly Banner[] = [
  {
    id: 'tournament',
    mark: '50 000',
    image: '/tournaments/weekly-race.jpg',
    href: '/tournaments',
    tone: '#0f5c45',
    titleKey: 'home.banners.tournament.title',
    textKey: 'home.banners.tournament.text',
    ctaKey: 'home.banners.tournament.cta',
  },
  {
    id: 'vip',
    mark: 'VIP',
    image: '/banners/vip.jpg',
    href: '/vip',
    tone: '#5a3f0e',
    titleKey: 'home.banners.vip.title',
    textKey: 'home.banners.vip.text',
    ctaKey: 'home.banners.vip.cta',
  },
  {
    id: 'bonus',
    mark: 'BONUS',
    image: '/banners/bonus.jpg',
    href: '/bonuses',
    tone: '#1f5b45',
    titleKey: 'home.banners.bonus.title',
    textKey: 'home.banners.bonus.text',
    ctaKey: 'home.banners.bonus.cta',
  },
  {
    id: 'referral',
    mark: '50%',
    image: '/banners/referral.jpg',
    href: '/referrals',
    tone: '#5b2340',
    titleKey: 'home.banners.referral.title',
    textKey: 'home.banners.referral.text',
    ctaKey: 'home.banners.referral.cta',
  },
];

// How long a slide holds before the carousel advances on its own.
export const BANNER_INTERVAL_MS = 6000;

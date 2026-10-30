import type { Metadata } from 'next';

import { HomeView } from '@/components/home/HomeView';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Major Casino — provably fair crypto casino',
  description:
    'Provably fair crypto casino: Crash, Mines, Plinko, Dice, Limbo, Chicken Road, Avia Masters, roulette, keno and slots — every outcome committed to a published seed hash before the round is played.',
  path: '/',
  absoluteTitle: true,
});

export default function DashboardHome() {
  return <HomeView />;
}

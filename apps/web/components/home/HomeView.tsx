'use client';

import { useEffect, useState } from 'react';

import { BigWins } from '@/components/feed/BigWins';
import { HomeDock } from '@/components/feed/HomeDock';
import { GameGrid } from '@/components/games/GameGrid';
import { BannerCarousel } from '@/components/home/BannerCarousel';
import { HomeFacts, HomeHero } from '@/components/home/HomeHero';
import { MegaPoster } from '@/components/freeMoney/MegaPoster';
import { HomeIntro } from '@/components/home/HomeIntro';
import { BottomDock } from '@/components/nav/BottomDock';
import { GameLaunchModal } from '@/components/modals/GameLaunchModal';

import {
  CATEGORIES,
  type CatalogueEntry,
  type GameCategory,
} from '@/lib/gameCatalogue';
export function HomeView() {
  const [category, setCategory] = useState<GameCategory>('all');
  const [launching, setLaunching] = useState<CatalogueEntry | null>(null);

  // The dock links here as /?c=<category> from other pages.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('c');
    if (wanted && CATEGORIES.some((entry) => entry.id === wanted)) {
      setCategory(wanted as GameCategory);
    }
  }, []);

  return (
    <>
      <div className="home__layout">
        <div className="home__main">
          {category === 'all' && (
            <>
              <HomeHero />
              <MegaPoster />
            </>
          )}
          <GameGrid
            category={category}
            onLaunch={setLaunching}
            onCategoryChange={setCategory}
          />
          {category === 'all' && (
            <>
              <BannerCarousel />
              <BigWins />
              <HomeFacts />
            </>
          )}
          <HomeIntro />
        </div>

        <HomeDock />
      </div>

      <BottomDock category={category} onCategoryChange={setCategory} />

      <GameLaunchModal
        entry={launching}
        category={category}
        onClose={() => setLaunching(null)}
      />
    </>
  );
}

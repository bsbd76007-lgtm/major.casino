'use client';

import { useState } from 'react';

import { JackpotDock } from '@/components/feed/JackpotDock';
import { GameGrid } from '@/components/games/GameGrid';
import { BannerCarousel } from '@/components/home/BannerCarousel';
import { HomeIntro } from '@/components/home/HomeIntro';
import { BottomDock } from '@/components/nav/BottomDock';
import { GameLaunchModal } from '@/components/modals/GameLaunchModal';

import {

  type CatalogueEntry,
  type GameCategory,
} from '@/lib/gameCatalogue';
export function HomeView() {
  const [category, setCategory] = useState<GameCategory>('all');
  const [launching, setLaunching] = useState<CatalogueEntry | null>(null);

  return (
    <>
      <div className="home__layout">
        <div className="home__main">
          {category === 'all' && <BannerCarousel />}
          <GameGrid
            category={category}
            onLaunch={setLaunching}
            onCategoryChange={setCategory}
          />
          <HomeIntro placement="footer" />
        </div>

        <JackpotDock />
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

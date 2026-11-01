'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

import { TetherMark } from '@/components/icons/TetherMark';
import { TournamentArt } from '@/components/tournaments/TournamentArt';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { BANNERS, BANNER_INTERVAL_MS, type Banner } from '@/lib/banners';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'mj-banner-carousel-styles';
const CSS = `
.bnr { position: relative; margin: 0 0 24px; }
.bnr__track { display: grid; grid-auto-flow: column; grid-auto-columns: 100%; gap: 12px;
  overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain;
  scrollbar-width: none; border-radius: var(--mj-r-lg); }
.bnr__track::-webkit-scrollbar { display: none; }
.bnr__slide { position: relative; display: block; aspect-ratio: 16 / 5; min-height: 168px;
  scroll-snap-align: start; overflow: hidden; color: #fff; text-decoration: none;
  border-radius: var(--mj-r-lg); background: var(--bnr-tone); }
.bnr__img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.bnr__card { position: absolute; inset: 0; overflow: hidden; }
.bnr__stripe { position: absolute; top: -20%; bottom: -20%; right: 22%; width: 56px;
  background: rgba(255,255,255,.08); transform: skewX(-18deg); }
.bnr__stripe + .bnr__stripe { right: calc(22% + 72px); width: 14px; background: rgba(255,255,255,.12); }
.bnr__mark { position: absolute; right: -12px; bottom: -28px; font-family: var(--mj-display);
  font-size: 168px; font-weight: 800; line-height: 1; letter-spacing: -.04em;
  color: transparent; -webkit-text-stroke: 2px rgba(255,255,255,.22); white-space: nowrap; }
.bnr__art { position: absolute; right: 4%; bottom: 0; height: 92%; width: auto; }
.bnr__usdt { flex: none; }
.bnr__tag { position: absolute; top: 16px; right: 16px; padding: 4px 8px; font-size: 11px;
  font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: var(--bnr-tone);
  background: #fff; border-radius: 2px; }
.bnr__plate { position: absolute; left: 20px; bottom: 20px; max-width: min(440px, calc(100% - 40px));
  display: flex; flex-direction: column; align-items: flex-start; gap: 6px;
  padding: 14px 16px; background: rgba(8, 9, 12, .62); border-radius: var(--mj-r-lg); }
.bnr__slide--card .bnr__plate { background: none; padding: 0; top: 50%; bottom: auto;
  transform: translateY(-50%); }
.bnr__title { display: flex; align-items: center; gap: 8px; margin: 0; font-family: var(--mj-display); font-size: 22px; font-weight: 700;
  line-height: 1.15; letter-spacing: -.01em; }
.bnr__text { margin: 0; font-size: 13.5px; line-height: 1.45; color: rgba(255,255,255,.82); }
.bnr__cta { margin-top: 4px; padding: 8px 14px; font-size: 13px; font-weight: 700;
  color: var(--mj-on-accent); background: var(--mj-accent-deep); border-radius: var(--mj-r); }
.bnr__slide:hover .bnr__cta { background: var(--mj-accent-mid); }
.bnr__slide:focus-visible { outline: 2px solid var(--mj-accent); outline-offset: 2px; }

.bnr__dots { position: absolute; right: 16px; bottom: 16px; display: flex; gap: 6px; }
.bnr__dot { width: 8px; height: 8px; padding: 0; border: 0; border-radius: var(--mj-r-pill);
  background: rgba(255,255,255,.35); cursor: pointer; transition: width var(--mj-t), background var(--mj-t); }
.bnr__dot[aria-current="true"] { width: 24px; background: #fff; }
.bnr__arrow { position: absolute; top: 50%; width: 32px; height: 32px; margin-top: -16px;
  display: grid; place-items: center; padding: 0; color: #fff; background: rgba(8,9,12,.55);
  border: 0; border-radius: var(--mj-r-pill); cursor: pointer; opacity: 0;
  transition: opacity var(--mj-t), background var(--mj-t); }
.bnr__arrow--prev { left: 12px; }
.bnr__arrow--next { right: 12px; }
.bnr:hover .bnr__arrow { opacity: 1; }
.bnr__arrow:hover { background: rgba(8,9,12,.8); }
@media (hover: none) { .bnr__arrow { display: none; } }

@media (max-width: 640px) {
  .bnr { margin-bottom: 20px; }
  .bnr__slide { aspect-ratio: 16 / 8; min-height: 150px; }
  .bnr__title { font-size: 17px; }
  .bnr__text { font-size: 12.5px; }
  .bnr__plate { left: 12px; bottom: 12px; padding: 10px 12px; max-width: calc(100% - 24px); }
  .bnr__mark { font-size: 104px; bottom: -16px; }
  .bnr__art { height: 70%; right: 2%; opacity: .9; }
  .bnr__stripe { display: none; }
  .bnr__dots { right: 12px; bottom: 12px; }
  .bnr__slide--card .bnr__plate { max-width: calc(100% - 120px); }
}
@media (prefers-reduced-motion: reduce) { .bnr__dot { transition: none; } }
`;

function Slide({ banner, index }: { banner: Banner; index: number }) {
  const { t } = useLanguage();
  // The photo is optional: until a file exists at banner.image the slide
  // draws its own card, so a missing upload never shows a broken image.
  const [hasImage, setHasImage] = useState(true);

  return (
    <Link
      href={banner.href}
      className={hasImage ? 'bnr__slide' : 'bnr__slide bnr__slide--card'}
      style={{ ['--bnr-tone' as string]: banner.tone }}
      data-index={index}
      aria-label={t(banner.titleKey)}
    >
      {hasImage ? (
        <img
          className="bnr__img"
          src={banner.image}
          alt=""
          loading={index === 0 ? 'eager' : 'lazy'}
          onError={() => setHasImage(false)}
        />
      ) : (
        <span className="bnr__card" aria-hidden="true">
          <span className="bnr__stripe" />
          <span className="bnr__stripe" />
          {banner.id === 'tournament' ? <TournamentArt className="bnr__art" /> : <span className="bnr__mark">{banner.mark}</span>}
          <span className="bnr__tag">Major</span>
        </span>
      )}
      <span className="bnr__plate">
        <span className="bnr__title">
          {banner.id === 'tournament' && <TetherMark size={22} className="bnr__usdt" />}
          {t(banner.titleKey)}
        </span>
        <span className="bnr__text">{t(banner.textKey)}</span>
        <span className="bnr__cta">{t(banner.ctaKey)}</span>
      </span>
    </Link>
  );
}

export function BannerCarousel() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(false);
  // Only the dot highlight follows the scroll; position itself stays native,
  // so swipes, the trackpad and the buttons never disagree.
  const [active, setActive] = useState(0);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
            setActive(Number((entry.target as HTMLElement).dataset.index ?? 0));
          }
        }
      },
      { root: track, threshold: [0.6] }
    );
    track.querySelectorAll('.bnr__slide').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const goTo = useCallback((index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const count = BANNERS.length;
    const next = ((index % count) + count) % count;
    track.scrollTo({ left: next * (track.clientWidth + 12), behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (BANNERS.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      if (pausedRef.current || document.hidden) return;
      const track = trackRef.current;
      if (!track) return;
      const current = Math.round(track.scrollLeft / (track.clientWidth + 12));
      goTo(current + 1);
    }, BANNER_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [goTo]);

  const pause = () => {
    pausedRef.current = true;
  };
  const resume = () => {
    pausedRef.current = false;
  };

  return (
    <section
      className="bnr"
      aria-roledescription="carousel"
      aria-label={t('home.banners.label')}
      onPointerEnter={pause}
      onPointerLeave={resume}
      onTouchStart={pause}
      onTouchEnd={resume}
      onFocus={pause}
      onBlur={resume}
    >
      <div className="bnr__track" ref={trackRef}>
        {BANNERS.map((banner, index) => (
          <Slide key={banner.id} banner={banner} index={index} />
        ))}
      </div>

      <button
        type="button"
        className="bnr__arrow bnr__arrow--prev"
        aria-label={t('home.banners.prev')}
        onClick={() => goTo(active - 1)}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        className="bnr__arrow bnr__arrow--next"
        aria-label={t('home.banners.next')}
        onClick={() => goTo(active + 1)}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className="bnr__dots">
        {BANNERS.map((banner, index) => (
          <button
            key={banner.id}
            type="button"
            className="bnr__dot"
            aria-current={index === active}
            aria-label={t(banner.titleKey)}
            onClick={() => goTo(index)}
          />
        ))}
      </div>
    </section>
  );
}

export default BannerCarousel;

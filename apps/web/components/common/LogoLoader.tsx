'use client';

import { BRAND_MARK_PATHS, BRAND_MARK_VIEWBOX } from '@/components/icons/BrandMark';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'mj-logo-loader-styles';
const CSS = `
.logo-load { display: block; color: var(--mj-text); }
.logo-load path { animation: logo-load 1.4s ease-in-out infinite; }
.logo-load path + path { animation-delay: .2s; }
@keyframes logo-load { 0%, 100% { opacity: 1; } 50% { opacity: .25; } }
@media (prefers-reduced-motion: reduce) { .logo-load path { animation: none; } }
`;

// The waiting indicator: the Major mark, its two strokes pulsing in turn.
export function LogoLoader({ size = 96, label = 'Loading' }: { size?: number; label?: string }) {
  useInjectedStyles(STYLE_ID, CSS);
  return (
    <svg
      className="logo-load"
      viewBox={BRAND_MARK_VIEWBOX}
      width={size}
      height={size}
      fill="currentColor"
      role="progressbar"
      aria-busy="true"
      aria-label={label}
    >
      {BRAND_MARK_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export default LogoLoader;

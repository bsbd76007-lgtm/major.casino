import type { SVGProps } from 'react';

export const BRAND_MARK_VIEWBOX = '0 0 708 641';
export const BRAND_MARK_PATHS = [
  'M0 478 216 0 438 491 360 641 218 340 156 478Z',
  'M419 168 498 0 708 478 549 478Z',
] as const;

export function BrandMark(props: Omit<SVGProps<SVGSVGElement>, 'children'>) {
  return (
    <svg
      viewBox={BRAND_MARK_VIEWBOX}
      width={30}
      height={27}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {BRAND_MARK_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

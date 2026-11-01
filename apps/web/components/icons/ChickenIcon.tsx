import type { GameIconProps } from '@/components/icons/types';

export function ChickenIcon({ size = 48, title, ...rest }: GameIconProps) {

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      {...rest}
    >
      {title && <title>{title}</title>}

      <rect x="4" y="30" width="40" height="14" rx="2" fill="#161a22" />
      <path
        d="M6 37h6M17 37h6M28 37h6M39 37h4"
        stroke="#b8862f"
        strokeWidth="2"
        strokeLinecap="round"
        opacity=".8"
      />

      <g>
        <ellipse cx="23" cy="20" rx="9" ry="10" fill="#f2f5f8" />
        <ellipse cx="25.5" cy="11" rx="6" ry="5.6" fill="#f2f5f8" />
        <ellipse cx="24" cy="5.6" rx="3.2" ry="2.6" fill="#c25560" />
        <path d="M31 11l5.5 1.6L31 14.4z" fill="#e0b055" />
        <circle cx="27.5" cy="10" r="1.2" fill="#11141a" />
        <path
          d="M20 29l-1.6 4M26 29l1.6 4"
          stroke="#e0b055"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export default ChickenIcon;

import type { GameIconProps } from '@/components/icons/types';

// Beaver Dam's lobby icon: a beaver over its log dam, flat fills on a 48 grid.
export function BeaverDamIcon({ size = 48, title, ...rest }: GameIconProps) {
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
      <rect x="3" y="33" width="42" height="11" rx="3" fill="#2f4553" />
      <rect x="5" y="35" width="12" height="7" rx="3.5" fill="#9a6338" />
      <rect x="18" y="35" width="12" height="7" rx="3.5" fill="#c08552" />
      <rect x="31" y="35" width="12" height="7" rx="3.5" fill="#9a6338" />
      <circle cx="11" cy="38.5" r="1.4" fill="#6b4224" />
      <circle cx="24" cy="38.5" r="1.4" fill="#9a6338" />
      <circle cx="37" cy="38.5" r="1.4" fill="#6b4224" />
      <circle cx="14.5" cy="9" r="3.4" fill="#6f4528" />
      <circle cx="33.5" cy="9" r="3.4" fill="#6f4528" />
      <circle cx="24" cy="18" r="12" fill="#9a6542" />
      <path d="M12.8 26.6c7.2 4.2 15.2 4.2 22.4 0l1.4 3.6c-8 4.6-17.2 4.6-25.2 0Z" fill="#00e701" />
      <ellipse cx="24" cy="22.4" rx="6.6" ry="4.8" fill="#d9a77a" />
      <ellipse cx="24" cy="19.8" rx="2.8" ry="1.9" fill="#2b1a10" />
      <rect x="21.6" y="24.4" width="4.8" height="5.2" rx="1" fill="#fff8e8" />
      <path d="M24 24.6v4.8" stroke="#d8c8a8" strokeWidth=".8" />
      <circle cx="18.6" cy="14.8" r="2" fill="#1a100a" />
      <circle cx="29.4" cy="14.8" r="2" fill="#1a100a" />
      <circle cx="19.2" cy="14.2" r=".7" fill="#ffffff" />
      <circle cx="30" cy="14.2" r=".7" fill="#ffffff" />
    </svg>
  );
}

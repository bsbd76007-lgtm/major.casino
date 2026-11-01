'use client';

// The tournament card's own picture until a photo is uploaded: a gold cup
// standing on stacks of USDT, flat fills only.
export function TournamentArt({ className }: { className?: string }) {
  const coin = (x: number, y: number, key: string) => (
    <g key={key}>
      <ellipse cx={x} cy={y + 5} rx="22" ry="8" fill="#1a7d5f" />
      <rect x={x - 22} y={y - 3} width="44" height="8" fill="#1a7d5f" />
      <ellipse cx={x} cy={y - 3} rx="22" ry="8" fill="#26A17B" />
      <ellipse cx={x} cy={y - 3} rx="15" ry="5" fill="none" stroke="#ffffff" strokeWidth="1.6" opacity=".8" />
    </g>
  );
  const stack = (x: number, base: number, count: number) =>
    Array.from({ length: count }, (_, i) => coin(x, base - i * 9, `${x}-${i}`));
  return (
    <svg className={className} viewBox="0 0 320 220" aria-hidden="true">
      {stack(60, 200, 5)}
      {stack(262, 200, 7)}
      {stack(214, 206, 3)}
      <rect x="128" y="182" width="64" height="18" fill="#7a5a14" />
      <rect x="138" y="168" width="44" height="16" fill="#b8862f" />
      <rect x="152" y="138" width="16" height="32" fill="#d9a441" />
      <path d="M112 40h96v34c0 34-22 60-48 60s-48-26-48-60Z" fill="#e0b055" />
      <path d="M160 40h48v34c0 34-22 60-48 60Z" fill="#c99a3e" />
      <path d="M112 52H90c0 30 12 44 30 46" fill="none" stroke="#e0b055" strokeWidth="9" />
      <path d="M208 52h22c0 30-12 44-30 46" fill="none" stroke="#c99a3e" strokeWidth="9" />
      <rect x="108" y="34" width="104" height="10" fill="#f0cb85" />
      <circle cx="160" cy="84" r="20" fill="#26A17B" />
      <path d="M152 76h16v5h-5.5v15h-5V81H152Z" fill="#ffffff" />
      <path d="M118 22l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1Z" fill="#f0cb85" />
      <path d="M206 14l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z" fill="#ffffff" opacity=".7" />
    </svg>
  );
}

export default TournamentArt;

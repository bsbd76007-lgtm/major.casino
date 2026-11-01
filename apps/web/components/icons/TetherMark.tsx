import type { SVGProps } from 'react';

// USDT's mark: the green disc with the white T and its ring. Drawn here like
// every other icon in the app, on a 48 viewBox.
export function TetherMark({ size = 40, ...rest }: Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false" {...rest}>
      <circle cx="24" cy="24" r="24" fill="#26A17B" />
      <path
        fill="#ffffff"
        d="M26.6 20.8v-3.4h7.8v-5.2H13.6v5.2h7.8v3.4c-6.3.3-11 1.5-11 3s4.7 2.7 11 3v10.7h5.2V26.8c6.3-.3 11-1.5 11-3s-4.7-2.7-11-3Zm0 5.1v0c-.2 0-1.2.1-3.4.1-1.8 0-3-.1-3.4-.1v0c-5.6-.2-9.7-1.2-9.7-2.3s4.1-2.1 9.7-2.3v3.8c.4 0 1.7.1 3.4.1 2.1 0 3.1-.1 3.4-.1v-3.8c5.6.2 9.7 1.2 9.7 2.3s-4.1 2.1-9.7 2.3Z"
      />
    </svg>
  );
}

export default TetherMark;

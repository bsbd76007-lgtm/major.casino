type Localized = { en: string; ru: string };

export interface Bonus {
  id: string;
  /** 'card' is information only; the other two pay. */
  kind: 'deposit' | 'friday' | 'card';
  deposit: number | null;
  name: Localized;
  text: Localized;
  /** A fraction: '1.5' is 150%. */
  rate: string | null;
  cap: string | null;
  link: 'deposit' | 'games' | 'vip' | 'free-money' | 'referrals' | null;
  active: boolean;
  image: string | null;
}

/** '0.025' → '2.5' */
export const ratePercent = (rate: string) => String(Math.round(Number(rate) * 10_000) / 100);

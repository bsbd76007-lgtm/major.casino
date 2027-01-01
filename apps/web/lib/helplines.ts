// Independent gambling support services. Check each one still answers before
// changing a number: a dead helpline is worse than none.
export const MAIN_HELPLINE = { name: 'Gambling Therapy', href: 'https://www.gamblingtherapy.org/' };

export const HELPLINES = [
  { ...MAIN_HELPLINE, key: 'helpWorld', phone: null },
  { name: 'GamCare', href: 'https://www.gamcare.org.uk/', key: 'helpUk', phone: '0808 8020 133' },
  { name: '1-800-GAMBLER', href: 'https://www.1800gambler.net/', key: 'helpUs', phone: '1-800-426-2537' },
  { name: 'Gamblers Anonymous', href: 'https://gamblersanonymous.org/', key: 'helpGa', phone: null },
] as const;

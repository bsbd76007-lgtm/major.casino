// Usernames sold ahead of the Major messenger. The rules follow Telegram's:
// Latin letters, digits and underscores, starting with a letter, not ending
// with an underscore and never two underscores in a row — but four
// characters is the shortest name on sale here.
export const USERNAME = {
  minLength: 4,
  maxLength: 32,
  // USD. Four-character names are the scarce ones and cost more.
  priceShort: '75.00',
  priceStandard: '50.00',
  shortLength: 4,
} as const;

// Names nobody can buy: they would pass as staff or as the house itself.
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  'admin',
  'administrator',
  'major',
  'majorcasino',
  'major_casino',
  'support',
  'help',
  'system',
  'official',
  'staff',
  'moderator',
  'telegram',
  'casino',
  'root',
  'null',
  'undefined',
]);

export type UsernameProblem =
  | 'too_short'
  | 'too_long'
  | 'bad_start'
  | 'bad_end'
  | 'bad_chars'
  | 'double_underscore'
  | 'reserved';

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@/, '').toLowerCase();
}

// Returns why `name` cannot be sold, or null when it is a valid name.
// Expects an already-normalised name.
export function usernameProblem(name: string): UsernameProblem | null {
  if (name.length < USERNAME.minLength) return 'too_short';
  if (name.length > USERNAME.maxLength) return 'too_long';
  if (!/^[a-z0-9_]+$/.test(name)) return 'bad_chars';
  if (!/^[a-z]/.test(name)) return 'bad_start';
  if (name.endsWith('_')) return 'bad_end';
  if (name.includes('__')) return 'double_underscore';
  if (RESERVED_USERNAMES.has(name)) return 'reserved';
  return null;
}

export function usernamePrice(name: string): string {
  return name.length <= USERNAME.shortLength ? USERNAME.priceShort : USERNAME.priceStandard;
}

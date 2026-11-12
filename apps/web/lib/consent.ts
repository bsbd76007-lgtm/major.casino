export type ConsentChoice = 'accepted' | 'rejected';

// The choice lives in a first-party cookie so it expires on its own: consent
// is asked again after CONSENT_MAX_AGE_DAYS instead of being kept forever.
const COOKIE_NAME = 'major_consent';
const CONSENT_MAX_AGE_DAYS = 180;

// Where the choice was kept before it moved to a cookie; read once to migrate.
const LEGACY_STORAGE_KEY = 'major.consent.analytics';

/** Fired with the new choice whenever it changes. */
export const CONSENT_EVENT = 'major:consent';
/** Fired to reopen the banner, e.g. from the footer's "Cookie settings". */
export const CONSENT_OPEN_EVENT = 'major:consent-open';

function isChoice(value: unknown): value is ConsentChoice {
  return value === 'accepted' || value === 'rejected';
}

function readCookie(): string | null {
  for (const part of document.cookie.split(';')) {
    const eq = part.indexOf('=');
    if (eq !== -1 && part.slice(0, eq).trim() === COOKIE_NAME) return part.slice(eq + 1).trim();
  }
  return null;
}

function writeCookie(choice: ConsentChoice): void {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie =
    `${COOKIE_NAME}=${choice}; Max-Age=${CONSENT_MAX_AGE_DAYS * 24 * 60 * 60}; Path=/; SameSite=Lax${secure}`;
}

export function readConsent(): ConsentChoice | null {
  if (typeof window === 'undefined') return null;

  const stored = readCookie();
  if (isChoice(stored)) return stored;

  try {
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (isChoice(legacy)) {
      writeCookie(legacy);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      return legacy;
    }
  } catch {
    // Storage blocked: fall through to "not chosen yet".
  }
  return null;
}

export function writeConsent(choice: ConsentChoice): void {
  if (typeof window === 'undefined') return;
  writeCookie(choice);
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: choice }));
}

export function openConsentSettings(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CONSENT_OPEN_EVENT));
}

import { createHash, createHmac, timingSafeEqual } from 'crypto';

import { config } from '../config';

// A Login Widget payload older than this is refused, so a captured one cannot
// be replayed indefinitely.
export const TELEGRAM_AUTH_MAX_AGE_SECONDS = 10 * 60;

export interface TelegramIdentity {
  telegramId: string;
  username: string | null;
}

export function telegramSignInEnabled(): boolean {
  return telegramBotId() !== null;
}

// The numeric id before the colon in the bot token is public — it is what the
// Login Widget is opened with — while the part after it stays secret.
export function telegramBotId(): string | null {
  const id = config.telegram.botToken.split(':')[0];
  return /^\d+$/.test(id) ? id : null;
}

// https://core.telegram.org/widgets/login#checking-authorization
export function verifyTelegramLogin(
  payload: Record<string, unknown>,
  nowMs = Date.now()
): TelegramIdentity | null {
  const token = config.telegram.botToken;
  if (!token || typeof payload.hash !== 'string') return null;

  const fields: string[] = [];
  for (const [key, value] of Object.entries(payload)) {
    if (key === 'hash' || value === undefined || value === null) continue;
    if (typeof value !== 'string' && typeof value !== 'number') return null;
    fields.push(`${key}=${value}`);
  }
  fields.sort();

  const secret = createHash('sha256').update(token).digest();
  const expected = createHmac('sha256', secret).update(fields.join('\n')).digest('hex');
  const given = payload.hash.toLowerCase();
  if (
    given.length !== expected.length ||
    !timingSafeEqual(Buffer.from(given), Buffer.from(expected))
  ) {
    return null;
  }

  const authDate = Number(payload.auth_date);
  const age = nowMs / 1000 - authDate;
  if (!Number.isFinite(authDate) || age > TELEGRAM_AUTH_MAX_AGE_SECONDS || age < -60) {
    return null;
  }

  const id = String(payload.id ?? '');
  if (!/^\d+$/.test(id)) return null;

  return {
    telegramId: id,
    username: typeof payload.username === 'string' ? payload.username : null,
  };
}

// Users is keyed on a unique email, and Telegram does not share one. A
// reserved .invalid address keeps the column honest: it can never be
// delivered to or collide with a real signup.
export function placeholderEmailFor(telegramId: string): string {
  return `tg-${telegramId}@telegram.invalid`;
}

import { createHmac, timingSafeEqual } from 'crypto';
import { readFile } from 'fs/promises';
import { resolve } from 'path';

import { config } from '../config';
import { prisma } from '../config/prisma';

export const LINK_TTL_SECONDS = 10 * 60;

const API_BASE = 'https://api.telegram.org';
const linkKey = `frigat:telegram-link:${config.jwtSecret}`;

function linkSignature(userId: string, expires: string): string {
  return createHmac('sha256', linkKey).update(`${userId}.${expires}`).digest('base64url').slice(0, 22);
}

export function createLinkToken(userId: string, nowMs = Date.now()) {
  const expiresAt = Math.floor(nowMs / 1000) + LINK_TTL_SECONDS;
  const expires = expiresAt.toString(36);
  const token = `${userId}_${expires}_${linkSignature(userId, expires)}`;
  if (token.length > 64 || !/^[A-Za-z0-9_-]+$/.test(token)) {
    throw new Error('user id does not fit a Telegram start parameter');
  }
  return { token, expiresAt: new Date(expiresAt * 1000) };
}

export function readLinkToken(token: string, nowMs = Date.now()): string | null {
  const first = token.indexOf('_');
  const second = token.indexOf('_', first + 1);
  if (first <= 0 || second <= first + 1) return null;

  const userId = token.slice(0, first);
  const expires = token.slice(first + 1, second);
  const given = Buffer.from(token.slice(second + 1));
  const expected = Buffer.from(linkSignature(userId, expires));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const expiresAt = parseInt(expires, 36);
  if (!Number.isFinite(expiresAt) || expiresAt * 1000 <= nowMs) return null;
  return userId;
}

export type ButtonIcon =
  | 'balance'
  | 'bets'
  | 'security'
  | 'site'
  | 'refresh'
  | 'back'
  | 'lock'
  | 'unlink'
  | 'confirm'
  | 'cancel';

export interface InlineButton {
  text: string;
  callback_data?: string;
  url?: string;
  icon?: ButtonIcon;
}

export type InlineKeyboard = InlineButton[][];

export async function telegramApi<T>(
  method: string,
  payload: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T | null> {
  if (!config.telegram.botToken) return null;
  try {
    const response = await fetch(`${API_BASE}/bot${config.telegram.botToken}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
    const body = (await response.json()) as { ok?: boolean; result?: T };
    return body.ok ? (body.result ?? null) : null;
  } catch {
    return null;
  }
}

let cachedUsername: string | null = null;

export async function botUsername(): Promise<string | null> {
  if (!config.telegram.botToken) return null;
  if (config.telegram.botUsername) return config.telegram.botUsername;
  if (!cachedUsername) {
    const me = await telegramApi<{ username?: string }>('getMe', {});
    cachedUsername = me?.username ?? null;
  }
  return cachedUsername;
}

export function siteUrl(): string | null {
  return config.webOrigins.find((origin) => origin.startsWith('https://')) ?? null;
}

function markup(keyboard: InlineKeyboard | undefined, withIcons: boolean) {
  if (!keyboard) return {};
  const icons = config.telegram.buttonIcons;
  return {
    reply_markup: {
      inline_keyboard: keyboard.map((row) =>
        row.map(({ icon, ...button }) => {
          const iconId = withIcons && icon ? icons[icon] : undefined;
          return iconId ? { ...button, icon_custom_emoji_id: iconId } : button;
        })
      ),
    },
  };
}

function usesIcons(keyboard?: InlineKeyboard): boolean {
  const icons = config.telegram.buttonIcons;
  return Boolean(keyboard?.some((row) => row.some((button) => button.icon && icons[button.icon])));
}

async function withIconFallback(
  method: string,
  payload: Record<string, unknown>,
  keyboard?: InlineKeyboard
): Promise<boolean> {
  const first = await telegramApi(method, { ...payload, ...markup(keyboard, true) });
  if (first !== null) return true;
  if (!usesIcons(keyboard)) return false;
  return (await telegramApi(method, { ...payload, ...markup(keyboard, false) })) !== null;
}

async function telegramUpload<T>(method: string, form: FormData): Promise<T | null> {
  if (!config.telegram.botToken) return null;
  try {
    const response = await fetch(`${API_BASE}/bot${config.telegram.botToken}/${method}`, {
      method: 'POST',
      body: form,
    });
    const body = (await response.json()) as { ok?: boolean; result?: T };
    return body.ok ? (body.result ?? null) : null;
  } catch {
    return null;
  }
}

const WELCOME_VIDEO_PATH = resolve(__dirname, '../../assets/telegram/welcome.mp4');
const WELCOME_VIDEO_META = { width: 1280, height: 720, duration: 10, supports_streaming: true };

let welcomeVideoId: string | null = null;
let welcomeVideoBytes: Buffer | null = null;

async function uploadWelcomeVideo(
  fields: Record<string, unknown>,
  keyboard: InlineKeyboard | undefined,
  withIcons: boolean
): Promise<string | null> {
  welcomeVideoBytes ??= await readFile(WELCOME_VIDEO_PATH).catch(() => null);
  if (!welcomeVideoBytes) return null;

  const form = new FormData();
  for (const [key, value] of Object.entries({ ...fields, ...markup(keyboard, withIcons) })) {
    form.append(key, typeof value === 'string' ? value : JSON.stringify(value));
  }
  form.append('video', new Blob([new Uint8Array(welcomeVideoBytes)], { type: 'video/mp4' }), 'welcome.mp4');

  const sent = await telegramUpload<{ video?: { file_id?: string } }>('sendVideo', form);
  if (!sent) return null;
  return sent.video?.file_id ?? '';
}

export async function sendWelcomeVideo(
  chatId: string,
  caption: string,
  keyboard?: InlineKeyboard
): Promise<boolean> {
  const fields = { chat_id: chatId, caption, ...WELCOME_VIDEO_META };

  if (welcomeVideoId) {
    if (await withIconFallback('sendVideo', { ...fields, video: welcomeVideoId }, keyboard)) return true;
    welcomeVideoId = null;
  }

  let uploaded = await uploadWelcomeVideo(fields, keyboard, true);
  if (uploaded === null && usesIcons(keyboard)) uploaded = await uploadWelcomeVideo(fields, keyboard, false);
  if (uploaded !== null) {
    if (uploaded) welcomeVideoId = uploaded;
    return true;
  }

  return sendTelegram(chatId, caption, keyboard);
}

export async function sendTelegram(chatId: string, text: string, keyboard?: InlineKeyboard): Promise<boolean> {
  return withIconFallback('sendMessage', { chat_id: chatId, text, disable_web_page_preview: true }, keyboard);
}

export async function editTelegram(
  chatId: string,
  messageId: number,
  text: string,
  keyboard?: InlineKeyboard
): Promise<boolean> {
  return withIconFallback(
    'editMessageText',
    { chat_id: chatId, message_id: messageId, text, disable_web_page_preview: true },
    keyboard
  );
}

export async function editTelegramCaption(
  chatId: string,
  messageId: number,
  caption: string,
  keyboard?: InlineKeyboard
): Promise<boolean> {
  return withIconFallback('editMessageCaption', { chat_id: chatId, message_id: messageId, caption }, keyboard);
}

export async function answerCallback(callbackId: string, text?: string): Promise<void> {
  await telegramApi('answerCallbackQuery', { callback_query_id: callbackId, ...(text ? { text } : {}) });
}

export async function notifyUser(userId: string, text: string, keyboard?: InlineKeyboard): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { telegramId: true } });
  if (!user?.telegramId) return false;
  return sendTelegram(user.telegramId, text, keyboard);
}

export const NOT_ME_KEYBOARD: InlineKeyboard = [
  [{ text: 'Not me — sign out everywhere', callback_data: 'lock', icon: 'lock' }],
];

export function maskEmail(email: string): string {
  const [name = '', domain = ''] = email.split('@');
  return `${name.slice(0, 1)}***@${domain}`;
}

export function verifyWebhookSecret(header: unknown): boolean {
  const secret = config.telegram.webhookSecret;
  if (!secret || typeof header !== 'string') return false;
  const given = Buffer.from(header);
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

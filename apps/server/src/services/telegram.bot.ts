import type { FastifyBaseLogger } from 'fastify';
import { Prisma } from '@prisma/client';

import { config } from '../config';
import { prisma } from '../config/prisma';
import { disconnectUser } from '../websocket/socket.server';
import { writeAudit } from './audit.service';
import {
  answerCallback,
  editTelegram,
  editTelegramCaption,
  maskEmail,
  readLinkToken,
  sendTelegram,
  sendWelcomeVideo,
  siteUrl,
  telegramApi,
  type InlineKeyboard,
} from './telegram.service';

interface TelegramUser {
  id: number;
  is_bot?: boolean;
  username?: string;
  first_name?: string;
  last_name?: string;
}

interface TelegramMessage {
  message_id: number;
  chat: { id: number; type: string };
  from?: TelegramUser;
  text?: string;
  video?: unknown;
  caption?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: {
    id: string;
    from: TelegramUser;
    message?: TelegramMessage;
    data?: string;
  };
}

interface View {
  text: string;
  keyboard?: InlineKeyboard;
}

const COMMANDS = [
  { command: 'menu', description: 'Open the menu' },
  { command: 'balance', description: 'Show your balance' },
  { command: 'bets', description: 'Your last bets' },
  { command: 'security', description: 'Account security' },
  { command: 'help', description: 'What this bot does' },
];

const BACK: InlineKeyboard = [[{ text: 'Menu', callback_data: 'menu', icon: 'back' }]];

const linkedSelect = {
  id: true,
  email: true,
  role: true,
  frozen: true,
  totpEnabled: true,
  totpBackupCodes: true,
  telegramLinkedAt: true,
  wallets: { select: { balance: true, currency: true } },
} satisfies Prisma.UserSelect;

type LinkedUser = Prisma.UserGetPayload<{ select: typeof linkedSelect }>;

function linkedUser(telegramId: string): Promise<LinkedUser | null> {
  return prisma.user.findFirst({ where: { telegramId, deletedAt: null }, select: linkedSelect });
}

function money(value: Prisma.Decimal | string): string {
  return new Prisma.Decimal(value).toFixed(2);
}

function gameName(gameType: string): string {
  const words = gameType.toLowerCase().split('_');
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function stamp(date: Date): string {
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

function siteRow(): InlineKeyboard {
  const url = siteUrl();
  return url ? [[{ text: 'Open Major Casino', url, icon: 'site' }]] : [];
}

function greeting(from: TelegramUser): string {
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ').trim();
  const handle = from.username ? `@${from.username}` : '';
  const who = name && handle ? `${name} (${handle})` : name || handle || 'there';
  return `Hi, ${who}!`;
}

function notLinkedView(): View {
  return {
    text: 'Welcome to Major Casino.\n\nThis Telegram is not connected to a Major Casino account yet. Open Major Casino → Account → Security and press "Connect Telegram".',
    keyboard: siteRow(),
  };
}

function helpView(): View {
  return {
    text: [
      'Major Casino bot',
      '',
      '• Security alerts — admin sign-ins and wrong codes, with a button to sign out everywhere',
      '• /balance — your balance',
      '• /bets — your last bets',
      '• /security — two-factor status and sign out everywhere',
      '• /menu — all of the above as buttons',
    ].join('\n'),
    keyboard: BACK,
  };
}

function menuView(user: LinkedUser): View {
  return {
    text: `Major Casino · ${maskEmail(user.email)}${user.frozen ? '\n⚠️ This account is frozen.' : ''}\n\nWhat would you like to see?`,
    keyboard: [
      [
        { text: 'Balance', callback_data: 'bal', icon: 'balance' },
        { text: 'Last bets', callback_data: 'bets', icon: 'bets' },
      ],
      [{ text: 'Security', callback_data: 'sec', icon: 'security' }],
      ...siteRow(),
      [{ text: 'Disconnect Telegram', callback_data: 'unlink', icon: 'unlink' }],
    ],
  };
}

function balanceView(user: LinkedUser): View {
  const lines = user.wallets.length
    ? user.wallets.map((w) => `${w.currency}: ${money(w.balance)}`)
    : ['USD: 0.00'];
  return {
    text: `💰 Balance\n\n${lines.join('\n')}\n\nUpdated ${stamp(new Date())}`,
    keyboard: [
      [
        { text: 'Refresh', callback_data: 'bal', icon: 'refresh' },
        { text: 'Menu', callback_data: 'menu', icon: 'back' },
      ],
    ],
  };
}

async function betsView(user: LinkedUser): Promise<View> {
  const rounds = await prisma.gameSession.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 5,
    select: { gameType: true, betAmount: true, payout: true, createdAt: true },
  });
  if (rounds.length === 0) return { text: '🎲 No bets yet.', keyboard: BACK };

  const lines = rounds.map((r) => {
    const won = new Prisma.Decimal(r.payout).gt(r.betAmount);
    return `${won ? '🟢' : '🔴'} ${gameName(r.gameType)} · bet ${money(r.betAmount)} → ${money(r.payout)}`;
  });
  return { text: `🎲 Last ${rounds.length} bets\n\n${lines.join('\n')}`, keyboard: BACK };
}

async function securityView(user: LinkedUser): Promise<View> {
  const lines = [
    '🛡 Security',
    '',
    `Two-factor sign-in: ${user.totpEnabled ? `on (${user.totpBackupCodes.length} backup codes left)` : 'off'}`,
    `Telegram connected: ${user.telegramLinkedAt ? stamp(user.telegramLinkedAt) : '—'}`,
  ];

  if (user.role === 'ADMIN') {
    const recent = await prisma.adminAuditLog.findMany({
      where: { adminId: user.id, action: { in: ['ADMIN_SESSION_OPENED', 'ADMIN_SESSION_FAILED'] } },
      orderBy: { createdAt: 'desc' },
      take: 3,
      select: { action: true, details: true, createdAt: true },
    });
    lines.push('', 'Recent admin panel access:');
    if (recent.length === 0) lines.push('none yet');
    for (const entry of recent) {
      const ip = (entry.details as { ip?: unknown } | null)?.ip;
      const label = entry.action === 'ADMIN_SESSION_OPENED' ? '✅ opened' : '❌ wrong code';
      lines.push(`${label} · ${stamp(entry.createdAt)}${typeof ip === 'string' ? ` · ${ip}` : ''}`);
    }
  }

  return {
    text: lines.join('\n'),
    keyboard: [[{ text: 'Sign out everywhere', callback_data: 'lock', icon: 'lock' }], ...BACK],
  };
}

function lockConfirmView(): View {
  return {
    text: 'Sign out of Major Casino on every device?\n\nAll sessions end immediately, including any open admin panel. Use this if a sign-in was not you.',
    keyboard: [
      [{ text: 'Yes, sign out everywhere', callback_data: 'lock:yes', icon: 'confirm' }],
      [{ text: 'Cancel', callback_data: 'menu', icon: 'cancel' }],
    ],
  };
}

async function lockAccount(user: LinkedUser, log: FastifyBaseLogger): Promise<View> {
  await prisma.user.update({ where: { id: user.id }, data: { tokenVersion: { increment: 1 } } });
  disconnectUser(user.id);
  if (user.role === 'ADMIN') {
    await writeAudit({ adminId: user.id, action: 'SESSIONS_REVOKED', details: { via: 'telegram' } });
  }
  log.warn({ userId: user.id }, 'all sessions revoked from telegram');
  return {
    text: '🔒 Done — every session is signed out.\n\nSign in again, and change your password if a sign-in was not you.',
    keyboard: [...siteRow(), ...BACK],
  };
}

function unlinkConfirmView(): View {
  return {
    text: 'Disconnect this Telegram from Major Casino? You will stop getting security alerts here.',
    keyboard: [
      [{ text: 'Yes, disconnect', callback_data: 'unlink:yes', icon: 'confirm' }],
      [{ text: 'Cancel', callback_data: 'menu', icon: 'cancel' }],
    ],
  };
}

async function unlink(user: LinkedUser, log: FastifyBaseLogger): Promise<View> {
  await prisma.user.update({
    where: { id: user.id },
    data: { telegramId: null, telegramUsername: null, telegramLinkedAt: null },
  });
  log.info({ userId: user.id }, 'telegram disconnected from the bot');
  return { text: 'Disconnected. You can connect again from Major Casino → Account → Security.' };
}

async function viewFor(action: string, user: LinkedUser, log: FastifyBaseLogger): Promise<View> {
  switch (action) {
    case 'bal':
      return balanceView(user);
    case 'bets':
      return betsView(user);
    case 'sec':
      return securityView(user);
    case 'lock':
      return lockConfirmView();
    case 'lock:yes':
      return lockAccount(user, log);
    case 'unlink':
      return unlinkConfirmView();
    case 'unlink:yes':
      return unlink(user, log);
    case 'help':
      return helpView();
    default:
      return menuView(user);
  }
}

const COMMAND_ACTIONS: Record<string, string> = {
  menu: 'menu',
  start: 'menu',
  balance: 'bal',
  bets: 'bets',
  security: 'sec',
  help: 'help',
};

async function linkFromStart(message: TelegramMessage, from: TelegramUser, token: string, log: FastifyBaseLogger) {
  const chatId = String(message.chat.id);
  const userId = readLinkToken(token);
  const user = userId
    ? await prisma.user.findUnique({ where: { id: userId }, select: { email: true, deletedAt: true } })
    : null;
  if (!userId || !user || user.deletedAt) {
    await sendTelegram(chatId, 'This link has expired. Press "Connect Telegram" on Major Casino again.');
    return;
  }

  const telegramId = String(from.id);
  const holder = await prisma.user.findUnique({ where: { telegramId }, select: { id: true } });
  if (holder && holder.id !== userId) {
    await sendTelegram(
      chatId,
      'This Telegram account is already connected to another Major Casino account. Disconnect it there first.'
    );
    return;
  }

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { telegramId, telegramUsername: from.username ?? null, telegramLinkedAt: new Date() },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      await sendTelegram(chatId, 'This Telegram account is already connected to another Major Casino account.');
      return;
    }
    throw err;
  }

  log.info({ userId, telegramId }, 'telegram account linked');
  const linked = await linkedUser(telegramId);
  const connected = `Connected to Major Casino account ${maskEmail(user.email)}. Security alerts for this account will arrive here.`;
  if (linked) {
    const menu = menuView(linked);
    await sendWelcomeVideo(chatId, `${greeting(from)}\n\n${connected}\n\n${menu.text}`, menu.keyboard);
  } else {
    await sendTelegram(chatId, connected);
  }
}

async function handleMessage(message: TelegramMessage, log: FastifyBaseLogger) {
  const from = message.from;
  if (!message.text || !from || from.is_bot || message.chat.type !== 'private') return;
  const chatId = String(message.chat.id);

  const command = /^\/([a-z]+)(?:@\w+)?(?:\s+(\S+))?\s*$/i.exec(message.text.trim());
  const name = command?.[1]?.toLowerCase();
  // Only known commands get a reply; plain text and unknown /commands are
  // ignored, so the bot never answers chatter.
  if (!name || !Object.hasOwn(COMMAND_ACTIONS, name)) return;

  if (name === 'start' && command?.[2]) {
    await linkFromStart(message, from, command[2], log);
    return;
  }

  const user = await linkedUser(String(from.id));
  const view = !user
    ? name === 'help'
      ? { ...helpView(), keyboard: siteRow() }
      : notLinkedView()
    : await viewFor(COMMAND_ACTIONS[name], user, log);

  if (name === 'start') await sendWelcomeVideo(chatId, `${greeting(from)}\n\n${view.text}`, view.keyboard);
  else await sendTelegram(chatId, view.text, view.keyboard);
}

function editView(message: TelegramMessage, view: View): Promise<boolean> {
  const chatId = String(message.chat.id);
  return message.video
    ? editTelegramCaption(chatId, message.message_id, view.text, view.keyboard)
    : editTelegram(chatId, message.message_id, view.text, view.keyboard);
}

async function handleCallback(query: NonNullable<TelegramUpdate['callback_query']>, log: FastifyBaseLogger) {
  const message = query.message;
  if (!message || message.chat.type !== 'private' || query.from.is_bot) {
    await answerCallback(query.id);
    return;
  }
  const chatId = String(message.chat.id);
  const user = await linkedUser(String(query.from.id));

  if (!user) {
    await answerCallback(query.id, 'This Telegram is not connected.');
    const view = notLinkedView();
    await editView(message, view);
    return;
  }

  const action = query.data ?? 'menu';
  const view = await viewFor(action, user, log);
  await answerCallback(query.id, action === 'lock:yes' ? 'Signed out everywhere' : undefined);
  const edited = await editView(message, view);
  if (!edited && action !== 'bal') await sendTelegram(chatId, view.text, view.keyboard);
}

export async function handleTelegramUpdate(update: TelegramUpdate, log: FastifyBaseLogger) {
  if (update.callback_query) await handleCallback(update.callback_query, log);
  else if (update.message) await handleMessage(update.message, log);
}

export function startTelegramBot(log: FastifyBaseLogger): () => void {
  if (!config.telegram.botToken) return () => {};

  void telegramApi('setMyCommands', { commands: COMMANDS });
  if (config.telegram.webhookSecret) return () => {};

  const controller = new AbortController();
  let offset = 0;

  void (async () => {
    log.info('telegram bot polling for updates');
    while (!controller.signal.aborted) {
      const updates = await telegramApi<TelegramUpdate[]>(
        'getUpdates',
        { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] },
        controller.signal
      );
      if (controller.signal.aborted) break;
      if (!updates) {
        await new Promise((resolve) => setTimeout(resolve, 5000));
        continue;
      }
      for (const update of updates) {
        offset = update.update_id + 1;
        await handleTelegramUpdate(update, log).catch((err: unknown) =>
          log.error({ err, updateId: update.update_id }, 'telegram update failed')
        );
      }
    }
  })();

  return () => controller.abort();
}

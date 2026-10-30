import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import * as argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { Prisma, Role } from '@prisma/client';

import { buildApp } from '../index';
import { config } from '../config';
import { prisma } from '../config/prisma';
import { resetRateLimits } from '../services/rateLimit.service';
import { handleTelegramUpdate } from '../services/telegram.bot';
import { createLinkToken, readLinkToken } from '../services/telegram.service';
import { base32Decode, currentStep, hotp } from '../services/totp.service';

let app: FastifyInstance;

beforeAll(async () => {
  (config.turnstile as { disabled: boolean }).disabled = true;
  (config as { adminTotpDisabled: boolean }).adminTotpDisabled = false;
  app = await buildApp({ logger: false });
  await app.ready();
});

beforeEach(() => resetRateLimits());

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const PASSWORD = 'correct horse battery staple 42';

async function makeUser(opts: { role?: Role; balance?: string } = {}) {
  const email = `acct-${Math.random().toString(16).slice(2)}@test.local`;
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await argon2.hash(PASSWORD),
      role: opts.role ?? Role.USER,
      wallets: { create: { currency: 'USD', balance: new Prisma.Decimal(opts.balance ?? '0') } },
    },
    select: { id: true, role: true },
  });
  const token = jwt.sign({ userId: user.id, role: user.role, tv: 0 }, config.jwtSecret, {
    subject: user.id,
    expiresIn: '5m',
  });
  return { id: user.id, email, token };
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });
const codeFor = (secret: string, ahead = 1) => hotp(base32Decode(secret), currentStep() + ahead);

async function enable2fa(token: string) {
  const setup = await app.inject({ method: 'POST', url: '/api/account/2fa/setup', headers: auth(token) });
  expect(setup.statusCode).toBe(200);
  const { secret, otpauthUri } = setup.json() as { secret: string; otpauthUri: string };
  expect(otpauthUri).toMatch(/^otpauth:\/\/totp\/Major%20Casino/);
  const enable = await app.inject({
    method: 'POST',
    url: '/api/account/2fa/enable',
    headers: auth(token),
    payload: { code: codeFor(secret, 0) },
  });
  expect(enable.statusCode).toBe(200);
  return { secret, backupCodes: (enable.json() as { backupCodes: string[] }).backupCodes };
}

describe('authenticator two-factor', () => {
  it('stays off until a correct code confirms the app, then issues 8 backup codes', async () => {
    const u = await makeUser();
    await app.inject({ method: 'POST', url: '/api/account/2fa/setup', headers: auth(u.token) });
    const wrong = await app.inject({
      method: 'POST',
      url: '/api/account/2fa/enable',
      headers: auth(u.token),
      payload: { code: '000000' },
    });
    expect(wrong.statusCode).toBe(401);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).totpEnabled).toBe(false);

    const u2 = await makeUser();
    const { backupCodes } = await enable2fa(u2.token);
    expect(backupCodes).toHaveLength(8);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u2.id } });
    expect(row.totpEnabled).toBe(true);
    expect(row.totpSecret).not.toMatch(/^[A-Z2-7]{32}$/);
    expect(row.totpBackupCodes).not.toContain(backupCodes[0]);
  });

  it('signs in only after the code, and the challenge is useless as a session', async () => {
    const u = await makeUser({ role: Role.ADMIN });
    const { secret } = await enable2fa(u.token);

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: u.email, password: PASSWORD },
    });
    expect(login.statusCode).toBe(200);
    const body = login.json() as { requiresTotp?: boolean; challenge?: string; token?: string };
    expect(body.requiresTotp).toBe(true);
    expect(body.token).toBeUndefined();

    const asSession = await app.inject({ method: 'GET', url: '/api/auth/me', headers: auth(body.challenge!) });
    expect(asSession.statusCode).toBe(401);

    const bad = await app.inject({
      method: 'POST',
      url: '/api/auth/2fa/verify',
      payload: { challenge: body.challenge, code: '123456' },
    });
    expect(bad.statusCode).toBe(401);

    const code = codeFor(secret);
    const ok = await app.inject({
      method: 'POST',
      url: '/api/auth/2fa/verify',
      payload: { challenge: body.challenge, code },
    });
    expect(ok.statusCode).toBe(200);
    const session = (ok.json() as { token: string }).token;
    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: auth(session) });
    expect(me.statusCode).toBe(200);
    expect((me.json() as { totpEnabled: boolean }).totpEnabled).toBe(true);

    const replay = await app.inject({
      method: 'POST',
      url: '/api/auth/2fa/verify',
      payload: { challenge: body.challenge, code },
    });
    expect(replay.statusCode).toBe(401);
  });

  it('accepts each backup code once', async () => {
    const u = await makeUser({ role: Role.ADMIN });
    const { backupCodes } = await enable2fa(u.token);
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: u.email, password: PASSWORD },
    });
    const { challenge } = login.json() as { challenge: string };
    const first = await app.inject({
      method: 'POST',
      url: '/api/auth/2fa/verify',
      payload: { challenge, code: backupCodes[3].toLowerCase() },
    });
    expect(first.statusCode).toBe(200);
    const again = await app.inject({
      method: 'POST',
      url: '/api/auth/2fa/verify',
      payload: { challenge, code: backupCodes[3] },
    });
    expect(again.statusCode).toBe(401);
  });

  it('will not turn off without a valid code', async () => {
    const u = await makeUser();
    const { secret } = await enable2fa(u.token);
    const noCode = await app.inject({ method: 'POST', url: '/api/account/2fa/disable', headers: auth(u.token), payload: {} });
    expect(noCode.statusCode).toBe(401);
    const off = await app.inject({
      method: 'POST',
      url: '/api/account/2fa/disable',
      headers: auth(u.token),
      payload: { code: codeFor(secret) },
    });
    expect(off.statusCode).toBe(200);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row.totpEnabled).toBe(false);
    expect(row.totpSecret).toBeNull();
  });
});

describe('telegram link', () => {
  const sent: Array<Record<string, unknown>> = [];

  const record = (url: unknown, init?: RequestInit) => {
    const fields =
      init?.body instanceof FormData
        ? Object.fromEntries([...init.body.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '<file>']))
        : (JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>);
    const body = { ...fields, method: String(url).split('/').pop() };
    sent.push(body);
    return body;
  };

  beforeAll(() => {
    Object.assign(config.telegram, { botToken: 'test-token', botUsername: 'major_test_bot' });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const body = record(url, init);
      const result = body.method === 'sendVideo' ? { video: { file_id: 'welcome-file-id' } } : {};
      return new Response(JSON.stringify({ ok: true, result }));
    });
  });

  afterAll(() => vi.restoreAllMocks());

  const startUpdate = (fromId: number, text: string) => ({
    update_id: fromId,
    message: { message_id: 1, chat: { id: fromId, type: 'private' }, from: { id: fromId, username: `tg${fromId}` }, text },
  });

  const press = (fromId: number, data: string) => ({
    update_id: fromId,
    callback_query: {
      id: `cb-${fromId}-${data}`,
      from: { id: fromId },
      data,
      message: { message_id: 2, chat: { id: fromId, type: 'private' } },
    },
  });

  const lastEdit = () =>
    [...sent].reverse().find((body) => body.method === 'editMessageText') as { text: string } | undefined;

  async function linkStart(token: string) {
    const res = await app.inject({ method: 'POST', url: '/api/account/telegram', headers: auth(token) });
    expect(res.statusCode).toBe(200);
    const { linkUrl } = res.json() as { linkUrl: string };
    expect(linkUrl).toMatch(/^https:\/\/t\.me\/major_test_bot\?start=[A-Za-z0-9_-]{1,64}$/);
    return new URL(linkUrl).searchParams.get('start')!;
  }

  it('links only the Telegram account that opened a signed link, then unlinks', async () => {
    const u = await makeUser();
    const start = await linkStart(u.token);
    const before = await app.inject({ method: 'GET', url: '/api/account/security', headers: auth(u.token) });
    expect((before.json() as { telegram: unknown }).telegram).toBeNull();

    await handleTelegramUpdate(startUpdate(700001, `/start ${start}`), app.log);
    const linked = await app.inject({ method: 'GET', url: '/api/account/security', headers: auth(u.token) });
    expect((linked.json() as { telegram: { username: string } }).telegram.username).toBe('tg700001');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).telegramId).toBe('700001');

    await app.inject({ method: 'DELETE', url: '/api/account/telegram', headers: auth(u.token) });
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row.telegramId).toBeNull();
  });

  it('rejects forged, expired and already-taken links', async () => {
    const u = await makeUser();
    const start = await linkStart(u.token);
    const forged = `${start.slice(0, -1)}${start.endsWith('A') ? 'B' : 'A'}`;
    await handleTelegramUpdate(startUpdate(700002, `/start ${forged}`), app.log);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).telegramId).toBeNull();

    const expired = createLinkToken(u.id, Date.now() - 11 * 60 * 1000).token;
    expect(readLinkToken(expired)).toBeNull();

    const other = await makeUser();
    await handleTelegramUpdate(startUpdate(700003, `/start ${await linkStart(other.token)}`), app.log);
    await handleTelegramUpdate(startUpdate(700003, `/start ${start}`), app.log);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).telegramId).toBeNull();
    expect(sent.at(-1)?.text).toMatch(/already connected/);
  });

  it('greets /start with the welcome video, uploading it once', async () => {
    await handleTelegramUpdate(startUpdate(700010, '/start'), app.log);
    const greeting = sent.at(-1)!;
    expect(greeting.method).toBe('sendVideo');
    expect(String(greeting.caption)).toMatch(/^Hi, @tg700010!\n\nWelcome to Major Casino/);
    expect(JSON.stringify(greeting.reply_markup)).toContain('Open Major Casino');

    await handleTelegramUpdate(startUpdate(700011, '/start'), app.log);
    const videos = sent.filter((body) => body.method === 'sendVideo').map((body) => body.video);
    expect(videos[0]).toBe('<file>');
    expect(videos.slice(1).every((video) => video === 'welcome-file-id')).toBe(true);
    expect(videos.length).toBeGreaterThan(1);
  });

  it('replies to commands only, never to plain text or unknown commands', async () => {
    const before = sent.length;
    await handleTelegramUpdate(startUpdate(700020, 'hello, anyone there?'), app.log);
    await handleTelegramUpdate(startUpdate(700020, '/whatever'), app.log);
    await handleTelegramUpdate(startUpdate(700020, 'balance'), app.log);
    expect(sent.length).toBe(before);

    await handleTelegramUpdate(startUpdate(700020, '/help'), app.log);
    expect(sent.length).toBe(before + 1);
  });

  it('answers the menu buttons only for the linked account', async () => {
    const u = await makeUser({ balance: '12.5' });
    await handleTelegramUpdate(startUpdate(700004, `/start ${await linkStart(u.token)}`), app.log);

    await handleTelegramUpdate(press(700004, 'bal'), app.log);
    expect(lastEdit()?.text).toMatch(/USD: 12\.50/);

    await handleTelegramUpdate(press(700005, 'bal'), app.log);
    expect(lastEdit()?.text).toMatch(/not connected/);
  });

  it('keeps default button colours, and drops icons when Telegram refuses them', async () => {
    const u = await makeUser();
    await handleTelegramUpdate(startUpdate(700007, `/start ${await linkStart(u.token)}`), app.log);
    Object.assign(config.telegram, { buttonIcons: { balance: '5379600444098093058' } });
    vi.mocked(globalThis.fetch).mockImplementation(async (url, init) => {
      const body = JSON.stringify(record(url, init));
      return new Response(JSON.stringify({ ok: !body.includes('icon_custom_emoji_id') }));
    });

    await handleTelegramUpdate(press(700007, 'menu'), app.log);
    const edits = sent.filter((body) => body.method === 'editMessageText').slice(-2);
    expect(JSON.stringify(edits[0])).toContain('icon_custom_emoji_id');
    const delivered = JSON.stringify(edits[1]);
    expect(delivered).not.toContain('icon_custom_emoji_id');
    expect(delivered).not.toContain('"style"');
    expect(delivered).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });

  it('signs out everywhere from the "Not me" button', async () => {
    const admin = await makeUser({ role: Role.ADMIN });
    await handleTelegramUpdate(startUpdate(700006, `/start ${await linkStart(admin.token)}`), app.log);

    await handleTelegramUpdate(press(700006, 'lock'), app.log);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).tokenVersion).toBe(0);

    await handleTelegramUpdate(press(700006, 'lock:yes'), app.log);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).tokenVersion).toBe(1);
    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: auth(admin.token) });
    expect(me.statusCode).toBe(401);
    const audit = await prisma.adminAuditLog.findFirst({ where: { adminId: admin.id, action: 'SESSIONS_REVOKED' } });
    expect(audit).not.toBeNull();
  });

  it('refuses without a session', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/account/telegram' });
    expect(res.statusCode).toBe(401);
  });
});

describe('deleting the account', () => {
  it('refuses while there is a balance, and with a wrong password', async () => {
    const rich = await makeUser({ balance: '12.50' });
    const res = await app.inject({
      method: 'POST',
      url: '/api/account/delete',
      headers: auth(rich.token),
      payload: { password: PASSWORD },
    });
    expect(res.statusCode).toBe(409);
    expect((res.json() as { error: string }).error).toBe('balance_not_empty');

    const u = await makeUser();
    const wrong = await app.inject({
      method: 'POST',
      url: '/api/account/delete',
      headers: auth(u.token),
      payload: { password: 'not it' },
    });
    expect(wrong.statusCode).toBe(401);
  });

  it('scrubs and freezes the account, and ends every session', async () => {
    const u = await makeUser();
    const res = await app.inject({
      method: 'POST',
      url: '/api/account/delete',
      headers: auth(u.token),
      payload: { password: PASSWORD },
    });
    expect(res.statusCode).toBe(200);

    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row.email).toBe(`deleted+${u.id}@deleted.invalid`);
    expect(row.frozen).toBe(true);
    expect(row.deletedAt).not.toBeNull();
    expect(row.tokenVersion).toBe(1);

    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: auth(u.token) });
    expect(me.statusCode).toBe(401);
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: u.email, password: PASSWORD },
    });
    expect(login.statusCode).toBe(401);
  });

  it('needs the authenticator code too when 2FA is on', async () => {
    const u = await makeUser();
    const { secret } = await enable2fa(u.token);
    const noCode = await app.inject({
      method: 'POST',
      url: '/api/account/delete',
      headers: auth(u.token),
      payload: { password: PASSWORD },
    });
    expect(noCode.statusCode).toBe(401);
    const ok = await app.inject({
      method: 'POST',
      url: '/api/account/delete',
      headers: auth(u.token),
      payload: { password: PASSWORD, code: codeFor(secret) },
    });
    expect(ok.statusCode).toBe(200);
  });
});

describe('admin session', () => {
  const ADMIN_SECRET = `${config.jwtSecret}:admin-session`;
  const adminHeaders = (token: string, adminSession: string) => ({
    ...auth(token),
    'x-admin-session': adminSession,
  });

  async function openSession(token: string, code: string) {
    return app.inject({ method: 'POST', url: '/api/admin/session', headers: auth(token), payload: { code } });
  }

  it('keeps the panel locked for an admin with no authenticator, whatever the role claim says', async () => {
    const admin = await makeUser({ role: Role.ADMIN });
    const metrics = await app.inject({ method: 'GET', url: '/api/admin/metrics', headers: auth(admin.token) });
    expect(metrics.statusCode).toBe(403);
    expect((metrics.json() as { error: string }).error).toBe('totp_required');

    const open = await openSession(admin.token, '000000');
    expect(open.statusCode).toBe(403);
    expect((open.json() as { error: string }).error).toBe('totp_required');
  });

  it('refuses a player token alone, and refuses non-admins outright', async () => {
    const admin = await makeUser({ role: Role.ADMIN });
    await enable2fa(admin.token);
    const locked = await app.inject({ method: 'GET', url: '/api/admin/metrics', headers: auth(admin.token) });
    expect(locked.statusCode).toBe(401);
    expect((locked.json() as { error: string }).error).toBe('admin_session_required');

    const player = await makeUser();
    await enable2fa(player.token);
    expect((await openSession(player.token, '000000')).statusCode).toBe(403);
    const forged = jwt.sign({ purpose: 'admin', tv: 0 }, ADMIN_SECRET, { subject: player.id, expiresIn: '5m' });
    const asPlayer = await app.inject({
      method: 'GET',
      url: '/api/admin/metrics',
      headers: adminHeaders(player.token, forged),
    });
    expect(asPlayer.statusCode).toBe(403);
  });

  it('opens on a valid code, audits both outcomes, and binds the session to its admin', async () => {
    const admin = await makeUser({ role: Role.ADMIN });
    const { backupCodes } = await enable2fa(admin.token);

    expect((await openSession(admin.token, '111111')).statusCode).toBe(401);
    const open = await openSession(admin.token, backupCodes[0]);
    expect(open.statusCode).toBe(200);
    const { adminSession } = open.json() as { adminSession: string };

    const metrics = await app.inject({
      method: 'GET',
      url: '/api/admin/metrics',
      headers: adminHeaders(admin.token, adminSession),
    });
    expect(metrics.statusCode).toBe(200);

    const actions = (await prisma.adminAuditLog.findMany({ where: { adminId: admin.id } })).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(['ADMIN_SESSION_FAILED', 'ADMIN_SESSION_OPENED']));

    const other = await makeUser({ role: Role.ADMIN });
    await enable2fa(other.token);
    const borrowed = await app.inject({
      method: 'GET',
      url: '/api/admin/metrics',
      headers: adminHeaders(other.token, adminSession),
    });
    expect(borrowed.statusCode).toBe(401);

    await prisma.user.update({ where: { id: admin.id }, data: { tokenVersion: { increment: 1 } } });
    const revoked = await app.inject({
      method: 'GET',
      url: '/api/admin/metrics',
      headers: adminHeaders(admin.token, adminSession),
    });
    expect(revoked.statusCode).not.toBe(200);
  });

  it('answers an empty code with code_required, without counting it as a failed attempt', async () => {
    const admin = await makeUser({ role: Role.ADMIN });
    await enable2fa(admin.token);

    const empty = await openSession(admin.token, '');
    expect(empty.statusCode).toBe(401);
    expect((empty.json() as { error: string }).error).toBe('code_required');

    const actions = (await prisma.adminAuditLog.findMany({ where: { adminId: admin.id } })).map((r) => r.action);
    expect(actions).not.toContain('ADMIN_SESSION_FAILED');
  });

  it('opens without a code and skips the step-up when ADMIN_2FA_DISABLED is on', async () => {
    const mutable = config as { adminTotpDisabled: boolean };
    mutable.adminTotpDisabled = true;
    try {
      const admin = await makeUser({ role: Role.ADMIN });
      const open = await openSession(admin.token, '');
      expect(open.statusCode).toBe(200);
      const { adminSession } = open.json() as { adminSession: string };
      const metrics = await app.inject({
        method: 'GET',
        url: '/api/admin/metrics',
        headers: adminHeaders(admin.token, adminSession),
      });
      expect(metrics.statusCode).toBe(200);

      const target = await makeUser();
      const iat = Math.floor(Date.now() / 1000) - 10 * 60;
      const stale = jwt.sign({ purpose: 'admin', tv: 0, iat }, ADMIN_SECRET, { subject: admin.id, expiresIn: '2h' });
      const freeze = await app.inject({
        method: 'POST',
        url: `/api/admin/users/${target.id}/freeze`,
        headers: adminHeaders(admin.token, stale),
        payload: { frozen: true, reason: 'step-up skipped' },
      });
      expect(freeze.statusCode).toBe(200);

      const enrolled = await makeUser({ role: Role.ADMIN });
      await enable2fa(enrolled.token);
      const login = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: enrolled.email, password: PASSWORD },
      });
      expect(login.statusCode).toBe(200);
      const body = login.json() as { token?: string; requiresTotp?: boolean };
      expect(body.requiresTotp).toBeUndefined();
      expect(body.token).toBeDefined();
    } finally {
      mutable.adminTotpDisabled = false;
    }
  });

  it('asks for a fresh code before money-moving actions', async () => {
    const admin = await makeUser({ role: Role.ADMIN });
    await enable2fa(admin.token);
    const target = await makeUser();
    const freeze = (adminSession: string) =>
      app.inject({
        method: 'POST',
        url: `/api/admin/users/${target.id}/freeze`,
        headers: adminHeaders(admin.token, adminSession),
        payload: { frozen: true, reason: 'step-up test' },
      });

    const iat = Math.floor(Date.now() / 1000) - 10 * 60;
    const stale = jwt.sign({ purpose: 'admin', tv: 0, iat }, ADMIN_SECRET, { subject: admin.id, expiresIn: '2h' });
    const readOk = await app.inject({ method: 'GET', url: '/api/admin/metrics', headers: adminHeaders(admin.token, stale) });
    expect(readOk.statusCode).toBe(200);
    const refused = await freeze(stale);
    expect(refused.statusCode).toBe(403);
    expect((refused.json() as { error: string }).error).toBe('step_up_required');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).frozen).toBe(false);

    const fresh = jwt.sign({ purpose: 'admin', tv: 0 }, ADMIN_SECRET, { subject: admin.id, expiresIn: '2h' });
    expect((await freeze(fresh)).statusCode).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).frozen).toBe(true);
  });

  it('hands an admin session to an admin who signs in with their authenticator', async () => {
    const admin = await makeUser({ role: Role.ADMIN });
    const { secret } = await enable2fa(admin.token);
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: admin.email, password: PASSWORD } });
    const { challenge } = login.json() as { challenge: string };
    const verify = await app.inject({
      method: 'POST',
      url: '/api/auth/2fa/verify',
      payload: { challenge, code: codeFor(secret) },
    });
    expect(verify.statusCode).toBe(200);
    const body = verify.json() as { token: string; adminSession?: string };
    expect(body.adminSession).toBeDefined();
    const metrics = await app.inject({
      method: 'GET',
      url: '/api/admin/metrics',
      headers: adminHeaders(body.token, body.adminSession!),
    });
    expect(metrics.statusCode).toBe(200);
  });
});

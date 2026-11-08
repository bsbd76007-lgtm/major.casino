import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { prisma } from '../config/prisma';
import { identityFromRequest } from '../middleware/auth';
import { publicHandle } from './games/bets.routes';

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_KEY = 200;
const MAX_IV = 32;
const MAX_CIPHERTEXT = 8000;
const PAGE = 200;
const SENDS_PER_MINUTE = 30;
// Seconds a message may live; null keeps it until deleted.
const ALLOWED_TTL = new Set([60, 3600, 86400, 604800]);

const sends = new Map<string, { count: number; resetAt: number }>();

function overSendLimit(userId: string): boolean {
  const now = Date.now();
  const entry = sends.get(userId);
  if (!entry || now >= entry.resetAt) {
    sends.set(userId, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > SENDS_PER_MINUTE;
}

const isB64 = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max && BASE64.test(value);

function requireUser(req: FastifyRequest, reply: FastifyReply): string | null {
  const identity = identityFromRequest(req);
  if (!identity) {
    void reply.code(401).send({ error: 'unauthorized' });
    return null;
  }
  return identity.userId;
}

async function findByAddress(address: string) {
  const clean = address.trim().replace(/^@/, '').toLowerCase();
  if (!clean || clean.length > 64) return null;
  const byName = await prisma.reservedUsername.findUnique({
    where: { name: clean },
    select: { userId: true },
  });
  const key = byName
    ? await prisma.messengerKey.findUnique({ where: { userId: byName.userId } })
    : await prisma.messengerKey.findFirst({
        where: { handle: { equals: address.trim().replace(/^@/, ''), mode: 'insensitive' } },
      });
  return key;
}

async function usernamesFor(userIds: string[]): Promise<Map<string, string>> {
  const rows = await prisma.reservedUsername.findMany({
    where: { userId: { in: userIds } },
    orderBy: { createdAt: 'asc' },
    select: { userId: true, name: true },
  });
  const names = new Map<string, string>();
  for (const row of rows) if (!names.has(row.userId)) names.set(row.userId, row.name);
  return names;
}

export function registerMessengerRoutes(app: FastifyInstance) {
  app.put<{ Body: { publicKey?: unknown } }>('/api/messenger/key', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return;
    const { publicKey } = req.body ?? {};
    if (!isB64(publicKey, MAX_KEY)) return reply.code(400).send({ error: 'bad_key' });
    const handle = publicHandle(userId);
    await prisma.messengerKey.upsert({
      where: { userId },
      update: { publicKey },
      create: { userId, handle, publicKey },
    });
    return { handle };
  });

  app.get('/api/messenger/lookup', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return;
    const address = (req.query as { address?: unknown }).address;
    if (typeof address !== 'string') return reply.code(400).send({ error: 'bad_request' });
    const key = await findByAddress(address);
    if (!key) return reply.code(404).send({ error: 'not_found' });
    const names = await usernamesFor([key.userId]);
    return { handle: key.handle, username: names.get(key.userId) ?? null, publicKey: key.publicKey };
  });

  app.post<{ Body: Record<string, unknown> }>('/api/messenger/messages', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return;
    if (overSendLimit(userId)) return reply.code(429).send({ error: 'slow_down' });

    const { to, ciphertext, iv, senderKey, recipientKey, ttlSeconds } = req.body ?? {};
    if (
      typeof to !== 'string' ||
      !isB64(ciphertext, MAX_CIPHERTEXT) ||
      !isB64(iv, MAX_IV) ||
      !isB64(senderKey, MAX_KEY) ||
      !isB64(recipientKey, MAX_KEY) ||
      (ttlSeconds !== null && ttlSeconds !== undefined && !ALLOWED_TTL.has(ttlSeconds as number))
    ) {
      return reply.code(400).send({ error: 'bad_request' });
    }

    const [mine, theirs] = await Promise.all([
      prisma.messengerKey.findUnique({ where: { userId } }),
      findByAddress(to),
    ]);
    if (!theirs) return reply.code(404).send({ error: 'not_found' });
    // Encrypted to a key that has since rotated: the reader could never open it.
    if (mine?.publicKey !== senderKey || theirs.publicKey !== recipientKey) {
      return reply.code(409).send({ error: 'key_changed' });
    }

    const message = await prisma.messengerMessage.create({
      data: {
        senderId: userId,
        recipientId: theirs.userId,
        senderKey,
        recipientKey,
        ciphertext,
        iv,
        expiresAt: typeof ttlSeconds === 'number' ? new Date(Date.now() + ttlSeconds * 1000) : null,
      },
      select: { id: true, createdAt: true },
    });
    return reply.code(201).send({ id: message.id, createdAt: message.createdAt.toISOString() });
  });

  app.get('/api/messenger/messages', async (req, reply) => {
    const userId = requireUser(req, reply);
    if (!userId) return;

    // Disappearing messages are really deleted, not just hidden.
    const now = new Date();
    await prisma.messengerMessage.deleteMany({ where: { expiresAt: { lte: now } } });

    const rows = await prisma.messengerMessage.findMany({
      where: { OR: [{ senderId: userId }, { recipientId: userId }] },
      orderBy: { createdAt: 'desc' },
      take: PAGE,
    });
    const peers = [...new Set(rows.map((r) => (r.senderId === userId ? r.recipientId : r.senderId)))];
    const [keys, names] = await Promise.all([
      prisma.messengerKey.findMany({ where: { userId: { in: peers } } }),
      usernamesFor(peers),
    ]);
    const keyOf = new Map(keys.map((k) => [k.userId, k]));

    return {
      messages: rows.reverse().map((row) => {
        const peerId = row.senderId === userId ? row.recipientId : row.senderId;
        return {
          id: row.id,
          mine: row.senderId === userId,
          peer: {
            handle: keyOf.get(peerId)?.handle ?? publicHandle(peerId),
            username: names.get(peerId) ?? null,
            publicKey: keyOf.get(peerId)?.publicKey ?? null,
          },
          senderKey: row.senderKey,
          recipientKey: row.recipientKey,
          ciphertext: row.ciphertext,
          iv: row.iv,
          expiresAt: row.expiresAt?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
        };
      }),
    };
  });
}

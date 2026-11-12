import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import WebSocket from 'ws';

import { config } from '../config';
import { prisma } from '../config/prisma';
import { seedPlayer, startServer } from './helpers/socket';

let app: FastifyInstance;
let port: number;

beforeAll(async () => {
  ({ app, port } = await startServer());
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const tokenFor = (userId: string, secret = config.jwtSecret) =>
  jwt.sign({ userId, role: 'USER', tv: 0 }, secret, { expiresIn: '5m' });

// Opens a socket and resolves with the negotiated protocol and the first frame.
function open(url: string, protocols?: string[]) {
  return new Promise<{ protocol: string; first: { type: string; data: Record<string, unknown> } }>(
    (resolve, reject) => {
      const ws = new WebSocket(url, protocols);
      ws.once('error', reject);
      ws.once('message', (raw) => {
        resolve({ protocol: ws.protocol, first: JSON.parse(raw.toString()) });
        ws.close();
      });
      ws.once('open', () => ws.send(JSON.stringify({ type: 'RESUME', gameType: 'DICE', payload: {} })));
    }
  );
}

describe('socket authentication', () => {
  it('accepts the token as a subprotocol and echoes only the fixed protocol name', async () => {
    const userId = await seedPlayer();
    const { protocol, first } = await open(`ws://127.0.0.1:${port}/ws`, [
      'major.v1',
      `bearer.${tokenFor(userId)}`,
    ]);
    expect(protocol).toBe('major.v1');
    expect(first.data.code).not.toBe('UNAUTHORIZED');
  });

  it('still accepts the legacy ?token= query from older clients', async () => {
    const userId = await seedPlayer();
    const { first } = await open(`ws://127.0.0.1:${port}/ws?token=${tokenFor(userId)}`);
    expect(first.data.code).not.toBe('UNAUTHORIZED');
  });

  it('rejects a subprotocol token signed with the wrong key', async () => {
    const userId = await seedPlayer();
    const { first } = await open(`ws://127.0.0.1:${port}/ws`, [
      'major.v1',
      `bearer.${tokenFor(userId, 'not-the-real-secret-not-the-real-secret')}`,
    ]);
    expect(first).toMatchObject({ type: 'ERROR', data: { code: 'UNAUTHORIZED' } });
  });
});

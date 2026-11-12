import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';

import { buildApp } from '../index';
import { prisma } from '../config/prisma';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp({ logger: false });
  app.get('/__test/boom', async () => {
    throw new Error('The table `public.SecretThing` does not exist in the current database.');
  });
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('error handler', () => {
  it('answers an unhandled error with a generic 500 that names nothing internal', async () => {
    const res = await app.inject({ method: 'GET', url: '/__test/boom' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: 'internal_error' });
    expect(res.body).not.toContain('SecretThing');
  });

  it('keeps client errors readable', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/payments/webhook',
      headers: { 'content-type': 'application/json' },
      payload: '{not json',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ statusCode: 400, error: 'Bad Request' });
  });
});

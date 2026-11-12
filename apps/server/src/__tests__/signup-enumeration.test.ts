import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { Role } from '@prisma/client';

import { buildApp } from '../index';
import { config } from '../config';
import { prisma } from '../config/prisma';
import { resetRateLimits } from '../services/rateLimit.service';

// Never reach a real SMTP server from tests; report mail as accepted.
const sent: string[] = [];
vi.mock('../services/mailer.service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/mailer.service')>()),
  sendMail: vi.fn(async (mail: { subject: string }) => {
    sent.push(mail.subject);
    return { delivered: true };
  }),
}));

let app: FastifyInstance;

beforeAll(async () => {
  (config.turnstile as { disabled: boolean }).disabled = true;
  app = await buildApp({ logger: false });
  await app.ready();
});

beforeEach(() => resetRateLimits());

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const PASSWORD = 'Correct-Horse-Battery-42';
const unique = () => Math.random().toString(16).slice(2);

const requestCode = (email: string) =>
  app.inject({
    method: 'POST',
    url: '/api/auth/register/request-code',
    payload: { email, password: PASSWORD },
  });

// The fields a caller can see, minus the dev-only code echo.
const visible = (body: Record<string, unknown>) => {
  const { devCode: _devCode, delivered: _delivered, email: _email, ...rest } = body;
  return rest;
};

describe('sign-up does not reveal registered emails', () => {
  it('answers a registered email exactly like a new one, without issuing a code', async () => {
    const existing = `taken-${unique()}@test.local`;
    await prisma.user.create({ data: { email: existing, passwordHash: 'x', role: Role.USER } });
    const fresh = `fresh-${unique()}@test.local`;

    const taken = await requestCode(existing);
    const open = await requestCode(fresh);

    expect(taken.statusCode).toBe(200);
    expect(open.statusCode).toBe(200);
    expect(visible(taken.json())).toEqual(visible(open.json()));

    expect(await prisma.otpCode.count({ where: { email: existing } })).toBe(0);
    expect(await prisma.otpCode.count({ where: { email: fresh } })).toBe(1);
    expect(sent).toContain('You already have a Major Casino account');
  });
});

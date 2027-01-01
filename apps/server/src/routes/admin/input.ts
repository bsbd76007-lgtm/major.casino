import { randomBytes } from 'crypto';
import type { FastifyReply } from 'fastify';

import { isUnknownAdminError } from '../../services/audit.service';

// Reading and refusing what an admin form sends.

export type Body = Record<string, unknown>;

const MAX_IMAGE_BYTES = 600_000;
export const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;

export class BadInput extends Error {}

export function text(body: Body, key: string, label: string, max: number, required = true): string {
  const value = typeof body[key] === 'string' ? (body[key] as string).trim() : '';
  if ((required && !value) || value.length > max) {
    throw new BadInput(`${label} ${required ? 'is required and ' : ''}can be at most ${max} characters.`);
  }
  return value;
}

// A JPEG the admin page has already scaled down; undefined leaves the picture alone.
export function image(body: Body) {
  if (body.image == null) return {};
  const bytes = Buffer.from(String(body.image), 'base64');
  if (bytes.length > MAX_IMAGE_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new BadInput('The picture must be a JPEG under 600 KB.');
  }
  return { image: bytes, imageAt: new Date() };
}

export function active(body: Body): boolean {
  if (typeof body.active !== 'boolean') throw new BadInput('active must be true or false.');
  return body.active;
}

export function newId(name: string, fallback: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return `${slug || fallback}-${randomBytes(3).toString('hex')}`;
}

export function refuse(reply: FastifyReply, err: unknown) {
  if (err instanceof BadInput) return reply.code(400).send({ error: 'bad_request', detail: err.message });
  if (isUnknownAdminError(err)) {
    return reply.code(409).send({ error: 'unknown_admin', detail: 'Nothing was changed.' });
  }
  throw err;
}

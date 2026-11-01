import type { FastifyInstance } from 'fastify';

import { identityFromRequest } from '../middleware/auth';
import { pushBalanceToUser } from '../websocket/socket.server';
import {
  AccountFrozenError,
  InsufficientFundsError,
  WalletNotFoundError,
} from '../services/ledger.service';
import {
  InvalidUsernameError,
  UsernameTakenError,
  listUsernames,
  purchaseUsername,
  quoteUsername,
} from '../services/username.service';

export function registerUsernameRoutes(app: FastifyInstance) {
  app.get('/api/usernames/check', async (req, reply) => {
    const name = (req.query as { name?: unknown }).name;
    if (typeof name !== 'string' || name.length > 64) {
      return reply.code(400).send({ error: 'bad_request' });
    }
    return quoteUsername(name);
  });

  app.get('/api/usernames/mine', async (req, reply) => {
    const identity = identityFromRequest(req);
    if (!identity) return reply.code(401).send({ error: 'unauthorized' });
    return { usernames: await listUsernames(identity.userId) };
  });

  app.post('/api/usernames', async (req, reply) => {
    const identity = identityFromRequest(req);
    if (!identity) return reply.code(401).send({ error: 'unauthorized' });

    const name = (req.body as { name?: unknown } | undefined)?.name;
    if (typeof name !== 'string' || name.length > 64) {
      return reply.code(400).send({ error: 'bad_request' });
    }

    try {
      const result = await purchaseUsername({ userId: identity.userId, name });
      void pushBalanceToUser(identity.userId);
      return reply.code(201).send(result);
    } catch (err) {
      if (err instanceof InvalidUsernameError) {
        return reply.code(400).send({ error: 'invalid_username', problem: err.problem });
      }
      if (err instanceof UsernameTakenError) return reply.code(409).send({ error: 'username_taken' });
      if (err instanceof InsufficientFundsError) {
        return reply.code(402).send({ error: 'insufficient_funds' });
      }
      if (err instanceof AccountFrozenError) return reply.code(403).send({ error: 'account_frozen' });
      if (err instanceof WalletNotFoundError) return reply.code(404).send({ error: 'wallet_not_found' });
      throw err;
    }
  });
}

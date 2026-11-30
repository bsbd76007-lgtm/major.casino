import { describe, it, expect } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';

import * as beaverDam from '../engines/beaverDam.engine';
import { replayBeaverDam, verifyBeaverDam } from '../../../web/lib/beaverDamVerify';

// The Verify round modal rebuilds a round with WebCrypto floats and the shared
// engine. It must reproduce the server's round exactly, for any seeds.
describe('beaver dam — browser verifier matches the server', () => {
  it('rebuilds the identical round for 100 random seed pairs', async () => {
    for (let i = 0; i < 100; i += 1) {
      const serverSeed = randomBytes(32).toString('hex');
      const clientSeed = randomBytes(8).toString('hex');
      const nonce = i * 7;
      const server = beaverDam.play({}, { serverSeed, clientSeed, nonce, hashedServerSeed: '' });
      const browser = await replayBeaverDam(serverSeed, clientSeed, nonce);
      expect(browser).toEqual(server.resultData);
    }
  });

  it('refuses a server seed that does not match the published hash', async () => {
    const serverSeed = randomBytes(32).toString('hex');
    const hash = createHash('sha256').update(serverSeed).digest('hex');
    expect((await verifyBeaverDam({ serverSeed, hashedServerSeed: hash, clientSeed: 'c', nonce: 1 })).commitmentOk).toBe(true);
    const wrong = await verifyBeaverDam({ serverSeed: 'x' + serverSeed, hashedServerSeed: hash, clientSeed: 'c', nonce: 1 });
    expect(wrong.commitmentOk).toBe(false);
    expect(wrong.round).toBeNull();
  });
});

// Rebuilds a Beaver Dam round in the browser from its seeds. The round logic
// is the server's own (@major/shared/beaver-dam, synchronous); the floats are
// the same HMAC-SHA256(serverSeed, "clientSeed:nonce:cursor") the server uses,
// computed with WebCrypto. WebCrypto is async and the engine is not, so the
// floats are precomputed in batches: run the engine, and if it asks for a
// cursor not computed yet, compute more and run again.

import { playRound, type BeaverDamRound } from '@major/shared/beaver-dam';

import { floatAt, verifyCommitment } from './verify';

class NeedMore extends Error {}

const BATCH = 256;

export async function replayBeaverDam(serverSeed: string, clientSeed: string, nonce: number): Promise<BeaverDamRound> {
  const floats: number[] = [];
  const extendTo = async (n: number) => {
    while (floats.length < n) {
      const from = floats.length;
      const batch = await Promise.all(
        Array.from({ length: Math.min(BATCH, n - from) }, (_, i) => floatAt(serverSeed, clientSeed, nonce, from + i))
      );
      floats.push(...batch);
    }
  };

  let want = 512;
  for (;;) {
    await extendTo(want);
    try {
      return playRound((cursor) => {
        if (cursor >= floats.length) throw new NeedMore();
        return floats[cursor];
      });
    } catch (err) {
      if (!(err instanceof NeedMore)) throw err;
      want *= 2;
    }
  }
}

export interface BeaverDamVerdict {
  /** sha256(serverSeed) equals the hash published before the round. */
  commitmentOk: boolean;
  round: BeaverDamRound | null;
}

export async function verifyBeaverDam(input: {
  serverSeed: string;
  hashedServerSeed: string;
  clientSeed: string;
  nonce: number;
}): Promise<BeaverDamVerdict> {
  const commitmentOk = await verifyCommitment(input.serverSeed, input.hashedServerSeed);
  if (!commitmentOk) return { commitmentOk, round: null };
  return { commitmentOk, round: await replayBeaverDam(input.serverSeed, input.clientSeed, input.nonce) };
}

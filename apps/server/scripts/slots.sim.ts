// Monte Carlo for every framework slot. Plays full rounds (base spin + all
// free spins it triggers, or bought features) through the real engine.
//
//   npm run sim -- --game=hearts-of-aurora --spins=1000000        # real HMAC, random seeds
//   npm run sim -- --game=hearts-of-aurora --buy                  # the feature buy, RTP vs its cost
//   npm run sim -- --game=hearts-of-aurora --fast --spins=50000000  # xorshift, tuning only
//   npm run sim -- --game=hearts-of-aurora --scale=1              # override the paytable scale
//   npm run sim -- --game=hearts-of-aurora --rules=overrides.json # shallow config overrides
//
// The default run gives every round a fresh random server seed, client seed
// and nonce and draws through the live server's floatAt, so it measures the
// game players get. One worker per CPU.

import { randomBytes } from 'node:crypto';
import { cpus } from 'node:os';
import { readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

import { SLOT_GAMES, playSlotRound, resolveGame, type SlotGameConfig } from '@major/shared/slots';
import { floatAt } from '../src/engines/provable';

const BUCKETS = [0, 1, 2, 5, 10, 20, 50, 100, 250, 500, 1000, 2500, 5000, 10000] as const;

interface Stats {
  rounds: number;
  total: number;
  totalSq: number;
  base: number;
  free: number;
  hits: number;
  triggers: number;
  freeAwarded: number;
  freePlayed: number;
  retriggers: number;
  capped: number;
  maxWin: number;
  longest: number;
  longestTumbles: number;
  longestFree: number;
  tumbles: number;
  buckets: number[];
  bucketPay: number[];
}

const SCALARS = [
  'rounds', 'total', 'totalSq', 'base', 'free', 'hits', 'triggers', 'freeAwarded', 'freePlayed',
  'retriggers', 'capped', 'tumbles',
] as const;

function emptyStats(): Stats {
  return {
    rounds: 0, total: 0, totalSq: 0, base: 0, free: 0, hits: 0, triggers: 0, freeAwarded: 0,
    freePlayed: 0, retriggers: 0, capped: 0, maxWin: 0, longest: 0, longestTumbles: 0,
    longestFree: 0, tumbles: 0,
    buckets: new Array(BUCKETS.length).fill(0),
    bucketPay: new Array(BUCKETS.length).fill(0),
  };
}

function bucketOf(m: number, cap: number): number {
  if (m === 0) return 0;
  if (m >= cap) return BUCKETS.length - 1;
  for (let i = 1; i < BUCKETS.length - 1; i += 1) if (m < BUCKETS[i]) return i;
  return BUCKETS.length - 2;
}

function xorshift(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

interface Job {
  count: number;
  config: SlotGameConfig;
  scale?: number;
  buy: boolean;
  fast: boolean;
  seed: number;
}

function simulate(job: Job): Stats {
  const game = resolveGame(job.config, { scale: job.scale });
  const st = emptyStats();
  const rng = xorshift(job.seed);
  for (let i = 0; i < job.count; i += 1) {
    let source: (cursor: number) => number;
    if (job.fast) {
      source = () => rng();
    } else {
      const serverSeed = randomBytes(32).toString('hex');
      const clientSeed = randomBytes(8).toString('hex');
      const nonce = randomBytes(4).readUInt32BE(0) >>> 1;
      source = (cursor) => floatAt(serverSeed, clientSeed, nonce, cursor);
    }
    const r = playSlotRound(game, source, { buy: job.buy });
    st.rounds += 1;
    st.total += r.multiplier;
    st.totalSq += r.multiplier * r.multiplier;
    st.base += r.baseWin;
    st.free += r.freeWin;
    if (r.multiplier > 0) st.hits += 1;
    if (r.freeSpinsAwarded > 0) {
      st.triggers += 1;
      st.freeAwarded += r.freeSpinsAwarded;
      st.freePlayed += r.freeSpinsPlayed;
      st.retriggers += r.spins.filter((s) => s.kind === 'free' && s.awarded > 0).length;
    }
    if (r.maxWin) st.capped += 1;
    if (r.multiplier > st.maxWin) st.maxWin = r.multiplier;
    const length = r.tumbles + r.freeSpinsPlayed;
    if (length > st.longest) {
      st.longest = length;
      st.longestTumbles = r.tumbles;
      st.longestFree = r.freeSpinsPlayed;
    }
    st.tumbles += r.tumbles;
    const b = bucketOf(r.multiplier, job.config.maxWin);
    st.buckets[b] += 1;
    st.bucketPay[b] += r.multiplier;
  }
  return st;
}

function merge(a: Stats, b: Stats): Stats {
  const out = emptyStats();
  for (const k of SCALARS) out[k] = a[k] + b[k];
  out.maxWin = Math.max(a.maxWin, b.maxWin);
  const longer = a.longest >= b.longest ? a : b;
  out.longest = longer.longest;
  out.longestTumbles = longer.longestTumbles;
  out.longestFree = longer.longestFree;
  out.buckets = a.buckets.map((v, i) => v + b.buckets[i]);
  out.bucketPay = a.bucketPay.map((v, i) => v + b.bucketPay[i]);
  return out;
}

const pct = (x: number) => `${(x * 100).toFixed(3)}%`;
const num = (x: number, d = 2) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const oneIn = (n: number, k: number) => (k > 0 ? `1 in ${num(n / k, 0)}` : 'never');

function report(st: Stats, config: SlotGameConfig, job: Omit<Job, 'count' | 'seed' | 'config'>, scale: number, seconds: number) {
  const n = st.rounds;
  const cost = job.buy ? config.buy!.cost : 1;
  const mean = st.total / n;
  const sd = Math.sqrt(Math.max(0, st.totalSq / n - mean * mean));
  const ci = (1.96 * sd) / Math.sqrt(n) / cost;
  const out: string[] = [];
  const mode = `${job.fast ? 'xorshift (tuning)' : 'HMAC-SHA256, random seeds'}${job.buy ? `, feature buy at ${cost}×` : ''}`;
  out.push(`${config.id} — ${n.toLocaleString('en-US')} ${job.buy ? 'bought features' : 'rounds'}, ${mode}, ${seconds.toFixed(1)}s`);
  out.push(`paytable scale ${scale.toFixed(6)}`);
  out.push('');
  out.push(`RTP                 ${pct(mean / cost)}   (95% CI ±${pct(ci)})`);
  if (!job.buy) {
    out.push(`  base game         ${pct(st.base / n)}`);
    out.push(`  free spins        ${pct(st.free / n)}`);
  }
  out.push(`std dev             ${num(sd)}× bet`);
  out.push(`hit rate            ${pct(st.hits / n)}   (${oneIn(n, st.hits)})`);
  out.push(`avg tumbles/round   ${num(st.tumbles / n, 3)}`);
  out.push('');
  if (!job.buy) out.push(`free spins trigger  ${pct(st.triggers / n)}   (${oneIn(n, st.triggers)} rounds)`);
  out.push(`avg FS per feature  ${num(st.freePlayed / Math.max(st.triggers, 1))} played, ${num(st.freeAwarded / Math.max(st.triggers, 1))} awarded`);
  out.push(`retriggers          ${num(st.retriggers / Math.max(st.triggers, 1), 3)} per feature`);
  out.push(`avg feature pays    ${num(st.free / Math.max(st.triggers, 1))}× bet`);
  out.push('');
  out.push(`max win             ${num(st.maxWin)}× bet`);
  out.push(`${config.maxWin}× cap hit       ${st.capped}${st.capped ? ` (${oneIn(n, st.capped)})` : ''}`);
  out.push(`longest round       ${st.longest} steps (${st.longestTumbles} tumbles + ${st.longestFree} free spins)`);
  out.push('');
  out.push('win (× bet)                 rounds         share    RTP share');
  for (let i = 0; i < BUCKETS.length; i += 1) {
    const label =
      i === 0 ? '0 (no win)' : i === BUCKETS.length - 1 ? `${config.maxWin} (cap)` : `${BUCKETS[i - 1] === 0 ? '>0' : BUCKETS[i - 1]} – <${BUCKETS[i]}`;
    if (i > 0 && BUCKETS[i - 1] >= config.maxWin && i !== BUCKETS.length - 1) continue;
    out.push(
      `  ${label.padEnd(24)} ${String(st.buckets[i]).padStart(10)}   ${pct(st.buckets[i] / n).padStart(9)}   ${pct(st.bucketPay[i] / n / cost).padStart(9)}`
    );
  }
  console.log(out.join('\n'));
}

function arg(argv: string[], name: string): string | undefined {
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = argv.indexOf(`--${name}`);
  const next = i >= 0 ? argv[i + 1] : undefined;
  return next && !next.startsWith('--') ? next : undefined;
}

if (isMainThread) {
  const argv = process.argv.slice(2);
  const id = arg(argv, 'game');
  const base = id ? SLOT_GAMES[id] : undefined;
  if (!base) {
    console.error(`--game=<id> is required. Games: ${Object.keys(SLOT_GAMES).join(', ')}`);
    process.exit(1);
  }
  const rulesPath = arg(argv, 'rules');
  const config: SlotGameConfig = rulesPath ? { ...base, ...JSON.parse(readFileSync(rulesPath, 'utf8')) } : base;
  const rounds = Number(arg(argv, 'spins') ?? arg(argv, 'rounds') ?? 1_000_000);
  const buy = argv.includes('--buy');
  const fast = argv.includes('--fast');
  const scaleArg = arg(argv, 'scale');
  const scale = scaleArg === undefined ? undefined : Number(scaleArg);
  if (buy && !config.buy) {
    console.error(`${config.id} has no feature buy`);
    process.exit(1);
  }

  const threads = Math.min(cpus().length, Math.max(1, Math.ceil(rounds / 20_000)));
  const per = Math.floor(rounds / threads);
  const started = Date.now();
  let done = 0;
  let acc = emptyStats();
  for (let t = 0; t < threads; t += 1) {
    const count = t === threads - 1 ? rounds - per * (threads - 1) : per;
    const job: Job = { count, config, scale, buy, fast, seed: randomBytes(4).readUInt32BE(0) };
    const worker = new Worker(__filename, { workerData: job });
    worker.on('message', (st: Stats) => {
      acc = merge(acc, st);
      done += 1;
      if (done === threads) {
        const resolved = resolveGame(config, { scale });
        report(acc, config, { buy, fast, scale }, resolved.scale, (Date.now() - started) / 1000);
      }
    });
    worker.on('error', (err) => {
      console.error(err);
      process.exit(1);
    });
  }
} else {
  parentPort!.postMessage(simulate(workerData as Job));
}

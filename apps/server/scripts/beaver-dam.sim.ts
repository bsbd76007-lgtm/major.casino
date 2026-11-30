// Beaver Dam Monte Carlo. Plays N full rounds (base spin + every free spin it
// triggers) through the real engine and prints RTP, its base/free split, hit
// rate, the free-spin feature, max win and the win distribution.
//
//   npm run sim:beaver -w apps/server                  # 1,000,000 rounds, real HMAC, random seeds
//   npm run sim:beaver -w apps/server -- --rounds 200000
//   npm run sim:beaver -w apps/server -- --unscaled    # value scale 1, to re-measure UNSCALED_RTP
//   npm run sim:beaver -w apps/server -- --fast        # xorshift instead of HMAC, for tuning only
//   npm run sim:beaver -w apps/server -- --rules overrides.json
//
// Every round gets a fresh random server seed, client seed and nonce, and
// draws its floats through the same floatAt the live server uses — so the
// default run measures the game players actually get. Work is split across
// one worker per CPU.

import { randomBytes } from 'node:crypto';
import { cpus } from 'node:os';
import { readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

import { DEFAULT_RULES, playRound, type BeaverDamRules } from '@major/shared/beaver-dam';
import { floatAt } from '../src/engines/provable';

const BUCKETS = [0, 1, 2, 5, 10, 20, 50, 100, 250, 500, 1000, 2500, 5000] as const;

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
  longestCascades: number;
  longestFree: number;
  cascades: number;
  sizeReached: number[];
  buckets: number[];
  bucketPay: number[];
}

function emptyStats(): Stats {
  return {
    rounds: 0, total: 0, totalSq: 0, base: 0, free: 0, hits: 0, triggers: 0,
    freeAwarded: 0, freePlayed: 0, retriggers: 0, capped: 0, maxWin: 0,
    longest: 0, longestCascades: 0, longestFree: 0, cascades: 0,
    sizeReached: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    buckets: new Array(BUCKETS.length + 1).fill(0),
    bucketPay: new Array(BUCKETS.length + 1).fill(0),
  };
}

function bucketOf(m: number): number {
  if (m === 0) return 0;
  for (let i = 1; i < BUCKETS.length; i += 1) if (m < BUCKETS[i]) return i;
  return BUCKETS.length; // the cap itself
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

function simulate(rounds: number, rules: BeaverDamRules, fast: boolean, workerSeed: number): Stats {
  const st = emptyStats();
  const rng = xorshift(workerSeed);
  for (let i = 0; i < rounds; i += 1) {
    let source: (cursor: number) => number;
    if (fast) {
      source = () => rng();
    } else {
      const serverSeed = randomBytes(32).toString('hex');
      const clientSeed = randomBytes(8).toString('hex');
      const nonce = randomBytes(4).readUInt32BE(0) >>> 1;
      source = (cursor) => floatAt(serverSeed, clientSeed, nonce, cursor);
    }
    const r = playRound(source, rules);
    st.rounds += 1;
    st.total += r.multiplier;
    st.totalSq += r.multiplier * r.multiplier;
    st.base += r.baseWin;
    st.free += r.multiplier - r.baseWin;
    if (r.multiplier > 0) st.hits += 1;
    if (r.freeSpinsAwarded > 0) {
      st.triggers += 1;
      st.freeAwarded += r.freeSpinsAwarded;
      st.freePlayed += r.freeSpinsPlayed;
      st.retriggers += r.spins.filter((s) => s.kind === 'free' && s.awarded > 0).length;
    }
    if (r.maxWin) st.capped += 1;
    if (r.multiplier > st.maxWin) st.maxWin = r.multiplier;
    const length = r.cascades + r.freeSpinsPlayed;
    if (length > st.longest) {
      st.longest = length;
      st.longestCascades = r.cascades;
      st.longestFree = r.freeSpinsPlayed;
    }
    st.cascades += r.cascades;
    st.sizeReached[r.finalSize] += 1;
    const b = bucketOf(r.multiplier);
    st.buckets[b] += 1;
    st.bucketPay[b] += r.multiplier;
  }
  return st;
}

function merge(a: Stats, b: Stats): Stats {
  const out = emptyStats();
  for (const k of Object.keys(out) as (keyof Stats)[]) {
    const av = a[k];
    const bv = b[k];
    if (Array.isArray(av)) (out[k] as number[]) = av.map((v, i) => v + (bv as number[])[i]);
    else if (k === 'maxWin') out.maxWin = Math.max(a.maxWin, b.maxWin);
    else if (k === 'longest') {
      const pick = a.longest >= b.longest ? a : b;
      out.longest = pick.longest;
      out.longestCascades = pick.longestCascades;
      out.longestFree = pick.longestFree;
    } else if (k === 'longestCascades' || k === 'longestFree') continue;
    else (out[k] as number) = (av as number) + (bv as number);
  }
  return out;
}

const pct = (x: number) => `${(x * 100).toFixed(3)}%`;
const fmt = (x: number, d = 2) => x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

function report(st: Stats, rules: BeaverDamRules, mode: string, seconds: number) {
  const n = st.rounds;
  const rtp = st.total / n;
  const sd = Math.sqrt(st.totalSq / n - rtp * rtp);
  const ci = (1.96 * sd) / Math.sqrt(n);
  const lines: string[] = [];
  lines.push(`Beaver Dam — ${n.toLocaleString('en-US')} rounds, ${mode}, ${seconds.toFixed(1)}s`);
  lines.push(`value scale ${rules.valueScale.toFixed(6)}`);
  lines.push('');
  lines.push(`RTP                 ${pct(rtp)}   (95% CI ±${pct(ci)})`);
  lines.push(`  base game         ${pct(st.base / n)}`);
  lines.push(`  free spins        ${pct(st.free / n)}`);
  lines.push(`std dev             ${fmt(sd)}× bet`);
  lines.push(`hit rate            ${pct(st.hits / n)}   (1 in ${fmt(n / Math.max(st.hits, 1))})`);
  lines.push(`avg cascades/round  ${fmt(st.cascades / n, 3)}`);
  lines.push('');
  lines.push(`free spins trigger  ${pct(st.triggers / n)}   (1 in ${fmt(n / Math.max(st.triggers, 1), 0)} rounds)`);
  lines.push(`avg FS per trigger  ${fmt(st.freePlayed / Math.max(st.triggers, 1))} played, ${fmt(st.freeAwarded / Math.max(st.triggers, 1))} awarded`);
  lines.push(`retriggers          ${fmt(st.retriggers / Math.max(st.triggers, 1), 3)} per feature`);
  lines.push(`avg feature pays    ${fmt(st.free / Math.max(st.triggers, 1))}× bet`);
  lines.push('');
  lines.push(`max win             ${fmt(st.maxWin)}× bet`);
  lines.push(`5000× cap hit       ${st.capped} rounds${st.capped ? ` (1 in ${fmt(n / st.capped, 0)})` : ''}`);
  lines.push(`longest round       ${st.longest} steps (${st.longestCascades} cascades + ${st.longestFree} free spins)`);
  lines.push('');
  lines.push('grid size at round end');
  for (let s = rules.startSize; s <= rules.maxSize; s += 1) {
    lines.push(`  ${s}×${s}             ${pct(st.sizeReached[s] / n)}`);
  }
  lines.push('');
  lines.push('win distribution (× bet)    rounds        share      RTP share');
  const label = (i: number) => {
    if (i === 0) return '0 (no win)';
    if (i === BUCKETS.length) return `${BUCKETS[BUCKETS.length - 1]} (cap)`;
    return `${BUCKETS[i - 1] === 0 ? '>0' : BUCKETS[i - 1]} – <${BUCKETS[i]}`;
  };
  for (let i = 0; i <= BUCKETS.length; i += 1) {
    lines.push(
      `  ${label(i).padEnd(24)} ${String(st.buckets[i]).padStart(9)}   ${pct(st.buckets[i] / n).padStart(9)}   ${pct(st.bucketPay[i] / n).padStart(9)}`
    );
  }
  console.log(lines.join('\n'));
}

function parseArgs() {
  const argv = process.argv.slice(2);
  const get = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const rounds = Number(get('--rounds') ?? 1_000_000);
  const fast = argv.includes('--fast');
  const unscaled = argv.includes('--unscaled');
  const rulesPath = get('--rules');
  const overrides = rulesPath ? (JSON.parse(readFileSync(rulesPath, 'utf8')) as Partial<BeaverDamRules>) : {};
  const rules: BeaverDamRules = { ...DEFAULT_RULES, ...overrides, ...(unscaled ? { valueScale: 1 } : {}) };
  return { rounds, fast, rules, unscaled };
}

if (isMainThread) {
  const { rounds, fast, rules, unscaled } = parseArgs();
  const threads = Math.min(cpus().length, Math.max(1, Math.ceil(rounds / 20_000)));
  const per = Math.floor(rounds / threads);
  const started = Date.now();
  let done = 0;
  let acc = emptyStats();
  for (let t = 0; t < threads; t += 1) {
    const count = t === threads - 1 ? rounds - per * (threads - 1) : per;
    const worker = new Worker(__filename, {
      workerData: { count, rules, fast, seed: randomBytes(4).readUInt32BE(0) },
    });
    worker.on('message', (st: Stats) => {
      acc = merge(acc, st);
      done += 1;
      if (done === threads) {
        const mode = `${fast ? 'xorshift (tuning)' : 'HMAC-SHA256, random seeds'}${unscaled ? ', unscaled' : ''}`;
        report(acc, rules, mode, (Date.now() - started) / 1000);
      }
    });
    worker.on('error', (err) => {
      console.error(err);
      process.exit(1);
    });
  }
} else {
  const { count, rules, fast, seed } = workerData as { count: number; rules: BeaverDamRules; fast: boolean; seed: number };
  parentPort!.postMessage(simulate(count, rules, fast, seed));
}

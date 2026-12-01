'use client';

import { useSyncExternalStore } from 'react';

// Every sound in the app is synthesised here with WebAudio — no audio files,
// so nothing to fetch and nothing that can 404. Effects are short envelopes
// on oscillators and filtered noise; the background track is a slow
// generative pad scheduled a bar at a time.

export type SfxName =
  | 'bet'
  | 'click'
  | 'reveal'
  | 'gem'
  | 'explode'
  | 'cashout'
  | 'win'
  | 'bigWin'
  | 'lose'
  | 'spin'
  | 'reelStop'
  | 'flip'
  | 'land'
  | 'roll'
  | 'step'
  | 'tick'
  | 'line';

interface SoundPrefs {
  sfx: boolean;
  music: boolean;
}

const PREFS_KEY = 'major.sound';
const DEFAULT_PREFS: SoundPrefs = { sfx: true, music: false };

let prefs: SoundPrefs = DEFAULT_PREFS;
let prefsLoaded = false;
const listeners = new Set<() => void>();

function loadPrefs(): SoundPrefs {
  if (prefsLoaded || typeof window === 'undefined') return prefs;
  prefsLoaded = true;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SoundPrefs>;
      prefs = {
        sfx: typeof parsed.sfx === 'boolean' ? parsed.sfx : DEFAULT_PREFS.sfx,
        music: typeof parsed.music === 'boolean' ? parsed.music : DEFAULT_PREFS.music,
      };
    }
  } catch {
    // Storage blocked — keep the defaults for this visit.
  }
  return prefs;
}

function savePrefs(next: SoundPrefs) {
  prefs = next;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Not persisted; the choice still holds until the tab closes.
  }
  listeners.forEach((fn) => fn());
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.55;
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(master);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// Browsers — Safari on iOS above all — keep an AudioContext silent until it
// is resumed inside a user gesture, and a context first created outside one
// (a result arriving from the socket) can stay suspended for good. So the
// context is created and woken on the very first tap or key press anywhere,
// with a one-sample silent buffer played to unlock iOS output.
let unlockHooked = false;

function hookUnlock() {
  if (unlockHooked || typeof window === 'undefined') return;
  unlockHooked = true;
  // On iOS, WebAudio follows the ringer switch unless the page declares itself
  // as playback; without this a phone on silent plays nothing at all.
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  if (session) {
    try {
      session.type = 'playback';
    } catch {
      // Older Safari: the property exists but is read-only.
    }
  }
  const unlock = () => {
    const ac = audio();
    if (!ac) return;
    try {
      const buffer = ac.createBuffer(1, 1, ac.sampleRate);
      const src = ac.createBufferSource();
      src.buffer = buffer;
      src.connect(ac.destination);
      src.start(0);
    } catch {
      // Nothing to unlock with; the next gesture tries again.
    }
    if (ac.state === 'running') {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchend', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('touchend', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

if (typeof window !== 'undefined') hookUnlock();

function noise(ac: AudioContext): AudioBuffer {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

interface ToneSpec {
  freq: number;
  to?: number;
  type?: OscillatorType;
  at?: number;
  dur: number;
  gain?: number;
  attack?: number;
}

function tone(ac: AudioContext, out: AudioNode, spec: ToneSpec) {
  const start = ac.currentTime + (spec.at ?? 0);
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = spec.type ?? 'sine';
  osc.frequency.setValueAtTime(spec.freq, start);
  if (spec.to) osc.frequency.exponentialRampToValueAtTime(spec.to, start + spec.dur);
  const peak = spec.gain ?? 0.3;
  const attack = spec.attack ?? 0.005;
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(peak, start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, start + spec.dur);
  osc.connect(env).connect(out);
  osc.start(start);
  osc.stop(start + spec.dur + 0.02);
}

interface NoiseSpec {
  at?: number;
  dur: number;
  gain?: number;
  filter?: BiquadFilterType;
  freq: number;
  to?: number;
  q?: number;
}

function burst(ac: AudioContext, out: AudioNode, spec: NoiseSpec) {
  const start = ac.currentTime + (spec.at ?? 0);
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  const filter = ac.createBiquadFilter();
  filter.type = spec.filter ?? 'lowpass';
  filter.frequency.setValueAtTime(spec.freq, start);
  if (spec.to) filter.frequency.exponentialRampToValueAtTime(spec.to, start + spec.dur);
  filter.Q.value = spec.q ?? 1;
  const env = ac.createGain();
  env.gain.setValueAtTime(spec.gain ?? 0.4, start);
  env.gain.exponentialRampToValueAtTime(0.0001, start + spec.dur);
  src.connect(filter).connect(env).connect(out);
  src.start(start);
  src.stop(start + spec.dur + 0.02);
}

const NOTE = (semitonesFromA4: number) => 440 * 2 ** (semitonesFromA4 / 12);

// A ceramic chip set down: a hard, short click with a little body under it.
function chip(ac: AudioContext, out: AudioNode, at = 0, gain = 0.5) {
  burst(ac, out, { at, dur: 0.035, freq: 3800, filter: 'bandpass', q: 6, gain });
  burst(ac, out, { at: at + 0.004, dur: 0.06, freq: 1300, filter: 'bandpass', q: 4, gain: gain * 0.6 });
  tone(ac, out, { freq: 2350, at, dur: 0.05, type: 'sine', gain: gain * 0.12 });
}

// A coin: two inharmonic partials ringing out, the way metal does.
function coin(ac: AudioContext, out: AudioNode, at = 0, pitch = 1, gain = 0.14) {
  tone(ac, out, { freq: 2637 * pitch, at, dur: 0.32, type: 'sine', gain });
  tone(ac, out, { freq: 4186 * pitch * 1.03, at, dur: 0.22, type: 'sine', gain: gain * 0.6 });
  tone(ac, out, { freq: 1318 * pitch, at, dur: 0.12, type: 'triangle', gain: gain * 0.4 });
}

// `pitch` scales a recipe's frequencies where it makes sense (a reel stop
// climbing reel by reel); recipes that ignore it play as written.
const RECIPES: Record<SfxName, (ac: AudioContext, out: AudioNode, pitch: number) => void> = {
  click: (ac, out) => burst(ac, out, { dur: 0.025, freq: 2600, filter: 'bandpass', q: 5, gain: 0.35 }),
  bet: (ac, out) => {
    chip(ac, out, 0, 0.55);
    chip(ac, out, 0.07, 0.4);
  },
  reveal: (ac, out) => {
    tone(ac, out, { freq: 880, to: 1320, type: 'triangle', dur: 0.09, gain: 0.12 });
    burst(ac, out, { dur: 0.04, freq: 5000, filter: 'highpass', gain: 0.08 });
  },
  gem: (ac, out) => {
    coin(ac, out, 0, 1.2, 0.12);
    tone(ac, out, { freq: NOTE(19), type: 'sine', at: 0.05, dur: 0.4, gain: 0.08 });
  },
  explode: (ac, out) => {
    burst(ac, out, { dur: 0.9, freq: 1200, to: 60, gain: 0.85 });
    tone(ac, out, { freq: 90, to: 32, type: 'sine', dur: 0.9, gain: 0.55 });
    burst(ac, out, { at: 0.05, dur: 0.3, freq: 3000, filter: 'highpass', gain: 0.15 });
  },
  cashout: (ac, out) => {
    for (let i = 0; i < 5; i += 1) coin(ac, out, i * 0.045, 0.92 + (i % 3) * 0.06, 0.1);
    chip(ac, out, 0.24, 0.35);
  },
  win: (ac, out) => {
    // A bell-like major arpeggio with coins falling on the last note.
    [0, 4, 7, 12].forEach((step, i) => {
      tone(ac, out, { freq: NOTE(7 + step), type: 'sine', at: i * 0.09, dur: 0.6, gain: 0.13 });
      tone(ac, out, { freq: NOTE(19 + step), type: 'sine', at: i * 0.09, dur: 0.25, gain: 0.04 });
    });
    for (let i = 0; i < 6; i += 1) coin(ac, out, 0.36 + i * 0.06, 0.9 + (i % 4) * 0.05, 0.07);
  },
  bigWin: (ac, out) => {
    [0, 4, 7, 12, 16, 19, 24].forEach((step, i) => {
      tone(ac, out, { freq: NOTE(7 + step), type: 'sine', at: i * 0.07, dur: 0.8, gain: 0.11 });
      tone(ac, out, { freq: NOTE(19 + step), type: 'triangle', at: i * 0.07, dur: 0.3, gain: 0.035 });
    });
    [0, 4, 7].forEach((step) =>
      tone(ac, out, { freq: NOTE(7 + step), type: 'triangle', at: 0.5, dur: 1.6, gain: 0.08, attack: 0.03 })
    );
    for (let i = 0; i < 16; i += 1) coin(ac, out, 0.5 + i * 0.05, 0.85 + (i % 5) * 0.05, 0.06);
  },
  lose: (ac, out) => {
    // Muted and short: a loss should land, not nag.
    tone(ac, out, { freq: 196, to: 98, type: 'triangle', dur: 0.4, gain: 0.2 });
    tone(ac, out, { freq: 233, to: 116, type: 'sine', at: 0.08, dur: 0.45, gain: 0.12 });
    burst(ac, out, { dur: 0.15, freq: 300, to: 80, gain: 0.25 });
  },
  spin: (ac, out) => {
    for (let i = 0; i < 12; i += 1) {
      burst(ac, out, { at: i * 0.055, dur: 0.02, freq: 2200 + (i % 3) * 400, filter: 'bandpass', q: 8, gain: 0.22 });
    }
  },
  reelStop: (ac, out, pitch) => {
    tone(ac, out, { freq: 140 * pitch, to: 70 * pitch, type: 'sine', dur: 0.14, gain: 0.35 });
    tone(ac, out, { freq: 660 * pitch, type: 'triangle', at: 0.01, dur: 0.12, gain: 0.05 });
    chip(ac, out, 0, 0.3);
  },
  // One payline lighting up: a short bright chime, pitched per line.
  line: (ac, out, pitch) => {
    tone(ac, out, { freq: NOTE(12) * pitch, type: 'sine', dur: 0.35, gain: 0.1 });
    tone(ac, out, { freq: NOTE(19) * pitch, type: 'sine', at: 0.06, dur: 0.4, gain: 0.08 });
    coin(ac, out, 0.08, pitch, 0.06);
  },
  flip: (ac, out) => {
    coin(ac, out, 0, 1, 0.12);
    burst(ac, out, { dur: 0.3, freq: 800, to: 3500, filter: 'bandpass', q: 4, gain: 0.18 });
  },
  land: (ac, out) => {
    coin(ac, out, 0, 0.8, 0.14);
    coin(ac, out, 0.09, 0.82, 0.07);
    tone(ac, out, { freq: 150, to: 70, type: 'sine', dur: 0.18, gain: 0.3 });
  },
  roll: (ac, out) => {
    for (let i = 0; i < 7; i += 1) {
      burst(ac, out, { at: i * 0.05 + Math.random() * 0.02, dur: 0.03, freq: 1800, filter: 'bandpass', q: 5, gain: 0.3 });
    }
  },
  step: (ac, out) => {
    burst(ac, out, { dur: 0.04, freq: 900, filter: 'bandpass', q: 3, gain: 0.3 });
    tone(ac, out, { freq: 420, to: 260, type: 'triangle', dur: 0.06, gain: 0.12 });
  },
  // A woodblock: the counter and the roulette frets.
  tick: (ac, out, pitch) => {
    tone(ac, out, { freq: 1750 * pitch, type: 'triangle', dur: 0.025, gain: 0.08 });
    burst(ac, out, { dur: 0.015, freq: 3000, filter: 'bandpass', q: 6, gain: 0.12 });
  },
};

// Short phone vibrations for the moments that matter. Android browsers honour
// them; iOS Safari has no vibration API, so there it is simply silent.
const HAPTICS: Partial<Record<SfxName, number | number[]>> = {
  bet: 12,
  cashout: 25,
  win: [20, 40, 20],
  bigWin: [30, 50, 30, 50, 60],
  lose: 40,
  explode: 60,
};

export function sfx(name: SfxName, pitch = 1): void {
  if (!loadPrefs().sfx) return;
  const pattern = HAPTICS[name];
  if (pattern !== undefined && typeof navigator !== 'undefined') navigator.vibrate?.(pattern);
  const ac = audio();
  if (!ac || !sfxBus) return;
  try {
    RECIPES[name](ac, sfxBus, pitch);
  } catch {
    // A sound must never take a round down with it.
  }
}

// ---- Background track -----------------------------------------------------

// A late-night lounge groove at 104 BPM: soft four-on-the-floor kick,
// off-beat hats, a walking bass and electric-piano chords over a ii–V–I–vi
// turnaround in D. Generated a bar at a time; nothing repeats exactly
// because the hats and piano voicings are nudged per bar.
const BPM = 104;
const BEAT = 60 / BPM;
const BAR_SECONDS = BEAT * 4;

// Semitones from A4. Em9, A13, Dmaj9, Bm9.
const PROGRESSION: Array<{ root: number; chord: number[] }> = [
  { root: -17, chord: [-5, -2, 2, 5] },
  { root: -12, chord: [-5, -1, 4, 6] },
  { root: -19, chord: [-8, -3, 0, 4] },
  { root: -22, chord: [-10, -7, -3, 0] },
];

let musicTimer: number | null = null;
let nextBarAt = 0;
let barIndex = 0;

function kick(ac: AudioContext, out: AudioNode, at: number) {
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(110, at);
  osc.frequency.exponentialRampToValueAtTime(42, at + 0.12);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(0.32, at + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + 0.3);
}

function hat(ac: AudioContext, out: AudioNode, at: number, gain: number) {
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  const filter = ac.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 7500;
  const env = ac.createGain();
  env.gain.setValueAtTime(gain, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
  src.connect(filter).connect(env).connect(out);
  src.start(at);
  src.stop(at + 0.06);
}

function piano(ac: AudioContext, out: AudioNode, at: number, step: number, dur: number, gain: number) {
  // Electric piano: a sine with a quiet octave partial and a slow tremolo.
  for (const [mult, g] of [[1, 1], [2, 0.18]] as const) {
    const osc = ac.createOscillator();
    const env = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = NOTE(step) * mult;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain * g, at + 0.012);
    env.gain.exponentialRampToValueAtTime(gain * g * 0.35, at + 0.4);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    const trem = ac.createOscillator();
    const tremGain = ac.createGain();
    trem.frequency.value = 4.6;
    tremGain.gain.value = gain * g * 0.25;
    trem.connect(tremGain).connect(env.gain);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + dur + 0.05);
    trem.start(at);
    trem.stop(at + dur + 0.05);
  }
}

function bass(ac: AudioContext, out: AudioNode, at: number, step: number, dur: number) {
  const osc = ac.createOscillator();
  const filter = ac.createBiquadFilter();
  const env = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.value = NOTE(step);
  filter.type = 'lowpass';
  filter.frequency.value = 520;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(0.16, at + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(filter).connect(env).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

function scheduleBar(ac: AudioContext, out: AudioNode, at: number, bar: (typeof PROGRESSION)[number]) {
  for (let beat = 0; beat < 4; beat += 1) {
    const t = at + beat * BEAT;
    kick(ac, out, t);
    hat(ac, out, t + BEAT / 2, 0.05 + Math.random() * 0.02);
    if (Math.random() > 0.6) hat(ac, out, t + BEAT * 0.75, 0.025);
  }
  // Bass walks root, fifth, octave, approach note.
  const walk = [0, 7, 12, 10];
  walk.forEach((offset, i) => bass(ac, out, at + i * BEAT, bar.root + offset, BEAT * 0.9));
  // Piano comps on the "and" of one and on beat three, voicing varied.
  const lift = barIndex % 2 === 0 ? 0 : 12;
  for (const hit of [BEAT * 0.5, BEAT * 2]) {
    bar.chord.forEach((step, i) => {
      piano(ac, out, at + hit + i * 0.008, step + (i === 3 ? lift : 0), BEAT * 1.6, 0.045);
    });
  }
}

function startMusic() {
  const ac = audio();
  if (!ac || !musicBus || musicTimer !== null) return;
  musicBus.gain.cancelScheduledValues(ac.currentTime);
  musicBus.gain.setValueAtTime(musicBus.gain.value, ac.currentTime);
  musicBus.gain.linearRampToValueAtTime(0.6, ac.currentTime + 1.5);
  nextBarAt = ac.currentTime + 0.1;
  const pump = () => {
    if (!ctx || !musicBus) return;
    while (nextBarAt < ctx.currentTime + 1.5) {
      scheduleBar(ctx, musicBus, nextBarAt, PROGRESSION[barIndex % PROGRESSION.length]);
      nextBarAt += BAR_SECONDS;
      barIndex += 1;
    }
  };
  pump();
  musicTimer = window.setInterval(pump, 500);
}

function stopMusic() {
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  if (ctx && musicBus) {
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
    musicBus.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
  }
}

// Browsers only allow audio after a user gesture, so the track starts on the
// first one after the page asks for it, not on mount.
let musicWanted = false;
let gestureHooked = false;

function hookGesture() {
  if (gestureHooked || typeof window === 'undefined') return;
  gestureHooked = true;
  const onGesture = () => {
    if (musicWanted && loadPrefs().music) startMusic();
  };
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture);
}

export function requestMusic(wanted: boolean): void {
  musicWanted = wanted;
  hookGesture();
  if (wanted && loadPrefs().music && ctx && ctx.state === 'running') startMusic();
  if (!wanted) stopMusic();
}

export function setSoundPrefs(next: Partial<SoundPrefs>): void {
  const merged = { ...loadPrefs(), ...next };
  savePrefs(merged);
  if (next.music === true && musicWanted) startMusic();
  if (next.music === false) stopMusic();
  if (next.sfx === true) sfx('click');
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useSoundPrefs(): SoundPrefs {
  return useSyncExternalStore(subscribe, loadPrefs, () => DEFAULT_PREFS);
}

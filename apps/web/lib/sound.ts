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
  | 'tick';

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

const RECIPES: Record<SfxName, (ac: AudioContext, out: AudioNode) => void> = {
  click: (ac, out) => tone(ac, out, { freq: 1400, to: 900, type: 'triangle', dur: 0.05, gain: 0.18 }),
  bet: (ac, out) => {
    // A chip set down on felt: a short knock and a bright clack.
    burst(ac, out, { dur: 0.06, freq: 2400, filter: 'bandpass', q: 2, gain: 0.5 });
    tone(ac, out, { freq: 620, to: 380, type: 'triangle', dur: 0.09, gain: 0.25 });
    tone(ac, out, { freq: 1240, type: 'sine', at: 0.03, dur: 0.07, gain: 0.12 });
  },
  reveal: (ac, out) => tone(ac, out, { freq: 520, to: 780, type: 'triangle', dur: 0.12, gain: 0.2 }),
  gem: (ac, out) => {
    tone(ac, out, { freq: NOTE(15), type: 'sine', dur: 0.25, gain: 0.22 });
    tone(ac, out, { freq: NOTE(22), type: 'sine', at: 0.06, dur: 0.3, gain: 0.16 });
    tone(ac, out, { freq: NOTE(27), type: 'triangle', at: 0.1, dur: 0.35, gain: 0.08 });
  },
  explode: (ac, out) => {
    burst(ac, out, { dur: 0.7, freq: 1800, to: 80, gain: 0.9 });
    tone(ac, out, { freq: 140, to: 38, type: 'sawtooth', dur: 0.55, gain: 0.35 });
    tone(ac, out, { freq: 70, to: 30, type: 'sine', dur: 0.8, gain: 0.5 });
  },
  cashout: (ac, out) => {
    [0, 4, 7, 12].forEach((step, i) =>
      tone(ac, out, { freq: NOTE(12 + step), type: 'triangle', at: i * 0.05, dur: 0.18, gain: 0.18 })
    );
    burst(ac, out, { at: 0.18, dur: 0.25, freq: 6000, filter: 'highpass', gain: 0.12 });
  },
  win: (ac, out) => {
    [0, 4, 7, 12, 16].forEach((step, i) =>
      tone(ac, out, { freq: NOTE(3 + step), type: 'triangle', at: i * 0.07, dur: 0.3, gain: 0.2 })
    );
    tone(ac, out, { freq: NOTE(15), type: 'sine', at: 0.35, dur: 0.6, gain: 0.14 });
  },
  bigWin: (ac, out) => {
    [0, 4, 7, 12, 16, 19, 24].forEach((step, i) =>
      tone(ac, out, { freq: NOTE(3 + step), type: 'square', at: i * 0.06, dur: 0.22, gain: 0.08 })
    );
    [0, 4, 7].forEach((step) =>
      tone(ac, out, { freq: NOTE(15 + step), type: 'triangle', at: 0.45, dur: 1.1, gain: 0.14, attack: 0.02 })
    );
    for (let i = 0; i < 6; i += 1) {
      burst(ac, out, { at: 0.45 + i * 0.09, dur: 0.12, freq: 7000, filter: 'highpass', gain: 0.08 });
    }
  },
  lose: (ac, out) => {
    tone(ac, out, { freq: 330, to: 160, type: 'sawtooth', dur: 0.45, gain: 0.14 });
    tone(ac, out, { freq: 247, to: 110, type: 'triangle', at: 0.12, dur: 0.55, gain: 0.18 });
    burst(ac, out, { dur: 0.3, freq: 400, to: 90, gain: 0.25 });
  },
  spin: (ac, out) => {
    for (let i = 0; i < 10; i += 1) {
      burst(ac, out, { at: i * 0.07, dur: 0.035, freq: 3200, filter: 'bandpass', q: 4, gain: 0.25 });
    }
  },
  reelStop: (ac, out) => {
    tone(ac, out, { freq: 200, to: 90, type: 'triangle', dur: 0.12, gain: 0.3 });
    burst(ac, out, { dur: 0.05, freq: 1800, filter: 'bandpass', gain: 0.3 });
  },
  flip: (ac, out) => {
    burst(ac, out, { dur: 0.35, freq: 600, to: 3000, filter: 'bandpass', q: 3, gain: 0.3 });
    tone(ac, out, { freq: 1800, to: 2600, type: 'sine', dur: 0.12, gain: 0.08 });
  },
  land: (ac, out) => {
    tone(ac, out, { freq: 180, to: 60, type: 'sine', dur: 0.25, gain: 0.45 });
    burst(ac, out, { dur: 0.12, freq: 900, to: 200, gain: 0.35 });
    tone(ac, out, { freq: 2200, type: 'triangle', at: 0.02, dur: 0.4, gain: 0.06 });
  },
  roll: (ac, out) => {
    for (let i = 0; i < 6; i += 1) {
      burst(ac, out, { at: i * 0.06 + Math.random() * 0.02, dur: 0.04, freq: 1400, filter: 'bandpass', q: 3, gain: 0.3 });
    }
  },
  step: (ac, out) => {
    tone(ac, out, { freq: 300, to: 180, type: 'triangle', dur: 0.08, gain: 0.25 });
    burst(ac, out, { dur: 0.05, freq: 1200, gain: 0.15 });
  },
  tick: (ac, out) => tone(ac, out, { freq: 2000, type: 'square', dur: 0.02, gain: 0.04 }),
};

export function sfx(name: SfxName): void {
  if (!loadPrefs().sfx) return;
  const ac = audio();
  if (!ac || !sfxBus) return;
  try {
    RECIPES[name](ac, sfxBus);
  } catch {
    // A sound must never take a round down with it.
  }
}

// ---- Background track -----------------------------------------------------

// Four slow minor-key chords; each bar plays a soft pad and a sparse pluck.
const PROGRESSION = [
  [-12, -9, -5, 0],
  [-16, -12, -9, -4],
  [-19, -15, -12, -7],
  [-14, -10, -7, -2],
];
const BAR_SECONDS = 4;

let musicTimer: number | null = null;
let nextBarAt = 0;
let barIndex = 0;

function scheduleBar(ac: AudioContext, out: AudioNode, at: number, chord: number[]) {
  for (const step of chord) {
    const osc = ac.createOscillator();
    const env = ac.createGain();
    const filter = ac.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.value = NOTE(step);
    osc.detune.value = (Math.random() - 0.5) * 12;
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.linearRampToValueAtTime(0.035, at + 1.2);
    env.gain.linearRampToValueAtTime(0.0001, at + BAR_SECONDS + 0.4);
    osc.connect(filter).connect(env).connect(out);
    osc.start(at);
    osc.stop(at + BAR_SECONDS + 0.5);
  }
  const plucks = [0, 1.5, 2.5];
  plucks.forEach((offset, i) => {
    const osc = ac.createOscillator();
    const env = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.value = NOTE(chord[(i + barIndex) % chord.length] + 24);
    const t = at + offset;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.05, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    osc.connect(env).connect(out);
    osc.start(t);
    osc.stop(t + 1);
  });
  // A low pulse under the bar.
  const sub = ac.createOscillator();
  const subEnv = ac.createGain();
  sub.type = 'sine';
  sub.frequency.value = NOTE(chord[0] - 12);
  subEnv.gain.setValueAtTime(0.0001, at);
  subEnv.gain.exponentialRampToValueAtTime(0.08, at + 0.05);
  subEnv.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
  sub.connect(subEnv).connect(out);
  sub.start(at);
  sub.stop(at + 1.7);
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

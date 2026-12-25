// Game-show sound, synthesized live with Web Audio: no files to load or license.
//
//   sfx('bonk')                 one-shot effects (see SFX below)
//   music.play('lobby')         a looping beat; music.stop() fades it out
//   useSoundOn() / setSoundOn() the mute switch, remembered per device
//
// The host screen has sound on by default. Players' phones (/p/…, /play/…) start muted and
// opt in, so a room full of phones doesn't go off at once. Browsers only allow audio after a
// tap or key press, so the context is created (or resumed) on the first gesture.
import { useSyncExternalStore } from 'react';

type Ctx = AudioContext;

let ctx: Ctx | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

const isPlayerPage = () => typeof location !== 'undefined' && /^\/(p|play)\//.test(location.pathname);
const storageKey = () => (isPlayerPage() ? 'boast:sound:player' : 'boast:sound:host');

function readOn(): boolean {
  try {
    const v = localStorage.getItem(storageKey());
    if (v === '1') return true;
    if (v === '0') return false;
  } catch { /* private mode */ }
  return !isPlayerPage();
}

const listeners = new Set<() => void>();
let on = typeof window !== 'undefined' ? readOn() : false;

export function soundOn() {
  return on;
}

export function setSoundOn(next: boolean) {
  on = next;
  try { localStorage.setItem(storageKey(), next ? '1' : '0'); } catch { /* ignore */ }
  if (next) {
    ensure();
    music.resume();
  } else {
    music.silence();
  }
  listeners.forEach(l => l());
}

export function useSoundOn(): boolean {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb); },
    () => on,
    () => false,
  );
}

/** Re-read the stored preference (routes differ: host vs player). */
export function refreshSoundPref() {
  const next = readOn();
  if (next !== on) {
    on = next;
    if (!on) music.silence();
    listeners.forEach(l => l());
  }
}

function ensure(): Ctx | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.22;
    musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// Unlock on the first gesture anywhere on the page.
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (on) {
      ensure();
      music.resume();
    }
  };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(c: Ctx, out: AudioNode, o: { type?: OscillatorType; f0: number; f1?: number; t: number; dur: number; peak?: number; attack?: number; detune?: number }) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f0, o.t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, o.t + o.dur);
  if (o.detune) osc.detune.value = o.detune;
  env(g, o.t, o.peak ?? 0.5, o.attack ?? 0.005, o.dur);
  osc.connect(g).connect(out);
  osc.start(o.t);
  osc.stop(o.t + (o.attack ?? 0.005) + o.dur + 0.05);
}

function noise(c: Ctx, out: AudioNode, o: { t: number; dur: number; peak?: number; type?: BiquadFilterType; f0: number; f1?: number; q?: number; attack?: number }) {
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.frequency.setValueAtTime(o.f0, o.t);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, o.t + o.dur);
  f.Q.value = o.q ?? 1;
  const g = c.createGain();
  env(g, o.t, o.peak ?? 0.5, o.attack ?? 0.003, o.dur);
  src.connect(f).connect(g).connect(out);
  src.start(o.t, Math.random());
  src.stop(o.t + (o.attack ?? 0.003) + o.dur + 0.05);
}

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

const SFX = {
  /** Cartoon bonk: a pitch-dropping knock. */
  bonk(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'sine', f0: 420, f1: 90, t, dur: 0.22, peak: 0.8 });
    tone(c, o, { type: 'triangle', f0: 900, f1: 300, t, dur: 0.08, peak: 0.3 });
    noise(c, o, { t, dur: 0.05, f0: 2500, peak: 0.3 });
  },
  /** A sharp open-hand slap. */
  slap(c: Ctx, o: AudioNode, t: number) {
    noise(c, o, { t, dur: 0.09, type: 'highpass', f0: 1800, peak: 0.9 });
    tone(c, o, { type: 'sine', f0: 200, f1: 80, t, dur: 0.07, peak: 0.4 });
  },
  /** Heavy punch with a low body. */
  punch(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'sine', f0: 160, f1: 45, t, dur: 0.3, peak: 0.9 });
    noise(c, o, { t, dur: 0.12, type: 'lowpass', f0: 1200, f1: 200, peak: 0.6 });
  },
  /** Ground-shaking thud for screen shakes. */
  thud(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'sine', f0: 90, f1: 35, t, dur: 0.45, peak: 0.8 });
    noise(c, o, { t, dur: 0.2, type: 'lowpass', f0: 400, peak: 0.4 });
  },
  /** Swoosh for entrances and fast moves. */
  whoosh(c: Ctx, o: AudioNode, t: number) {
    noise(c, o, { t, dur: 0.4, f0: 300, f1: 3000, q: 2, peak: 0.35, attack: 0.12 });
  },
  /** Knockout: a boom, then a sad slide down. */
  ko(c: Ctx, o: AudioNode, t: number) {
    SFX.punch(c, o, t);
    tone(c, o, { type: 'sawtooth', f0: 520, f1: 110, t: t + 0.15, dur: 0.9, peak: 0.18, attack: 0.03 });
    SFX.crowd(c, o, t + 0.1);
  },
  /** Gulp for drinking scenes. */
  gulp(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'sine', f0: 180, f1: 520, t, dur: 0.12, peak: 0.6 });
    tone(c, o, { type: 'sine', f0: 160, f1: 480, t: t + 0.18, dur: 0.12, peak: 0.5 });
  },
  /** Springy boing. */
  boing(c: Ctx, o: AudioNode, t: number) {
    const osc = c.createOscillator();
    const lfo = c.createOscillator();
    const lg = c.createGain();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(440, t + 0.5);
    lfo.frequency.value = 18;
    lg.gain.value = 40;
    lfo.connect(lg).connect(osc.frequency);
    env(g, t, 0.45, 0.01, 0.5);
    osc.connect(g).connect(o);
    osc.start(t); lfo.start(t);
    osc.stop(t + 0.6); lfo.stop(t + 0.6);
  },
  /** Crowd "ooooh": filtered noise swelling and falling. */
  crowd(c: Ctx, o: AudioNode, t: number) {
    for (const f of [420, 700, 1100]) noise(c, o, { t, dur: 1.3, f0: f, f1: f * 0.7, q: 6, peak: 0.22, attack: 0.25 });
  },
  /** Cheer: brighter crowd plus whistle. */
  cheer(c: Ctx, o: AudioNode, t: number) {
    for (const f of [600, 1200, 2400]) noise(c, o, { t, dur: 1.6, f0: f, q: 3, peak: 0.2, attack: 0.15 });
    tone(c, o, { type: 'sine', f0: 1800, f1: 2600, t: t + 0.2, dur: 0.35, peak: 0.12 });
  },
  /** Quick pop for cards and stickers. */
  pop(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'sine', f0: 600, f1: 1200, t, dur: 0.08, peak: 0.4 });
  },
  /** Countdown tick. */
  tick(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'square', f0: 1000, t, dur: 0.03, peak: 0.18 });
  },
  /** Urgent tick for the last seconds. */
  tickUrgent(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'square', f0: 1500, t, dur: 0.04, peak: 0.25 });
    tone(c, o, { type: 'square', f0: 750, t, dur: 0.04, peak: 0.12 });
  },
  /** Right answer: two bright notes up. */
  correct(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'triangle', f0: NOTE(76), t, dur: 0.18, peak: 0.45 });
    tone(c, o, { type: 'triangle', f0: NOTE(83), t: t + 0.11, dur: 0.35, peak: 0.45 });
  },
  /** Wrong answer: a low buzzer. */
  wrong(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'square', f0: 110, t, dur: 0.45, peak: 0.25 });
    tone(c, o, { type: 'square', f0: 116, t, dur: 0.45, peak: 0.2 });
  },
  /** Reveal sting: a rising stab. */
  sting(c: Ctx, o: AudioNode, t: number) {
    for (const n of [60, 64, 67, 72]) tone(c, o, { type: 'sawtooth', f0: NOTE(n), t, dur: 0.5, peak: 0.1, attack: 0.01 });
    noise(c, o, { t, dur: 0.6, type: 'highpass', f0: 5000, peak: 0.12 });
  },
  /** Cymbal crash. */
  crash(c: Ctx, o: AudioNode, t: number) {
    noise(c, o, { t, dur: 1.6, type: 'highpass', f0: 4500, peak: 0.35 });
  },
  /** Victory fanfare: a brassy arpeggio into a held chord. */
  fanfare(c: Ctx, o: AudioNode, t: number) {
    const steps = [60, 64, 67];
    steps.forEach((n, i) => {
      tone(c, o, { type: 'sawtooth', f0: NOTE(n), t: t + i * 0.12, dur: 0.14, peak: 0.16 });
      tone(c, o, { type: 'square', f0: NOTE(n + 12), t: t + i * 0.12, dur: 0.14, peak: 0.06 });
    });
    for (const n of [60, 64, 67, 72]) {
      tone(c, o, { type: 'sawtooth', f0: NOTE(n), t: t + 0.4, dur: 1.2, peak: 0.12, attack: 0.02, detune: 6 });
      tone(c, o, { type: 'sawtooth', f0: NOTE(n), t: t + 0.4, dur: 1.2, peak: 0.12, attack: 0.02, detune: -6 });
    }
    SFX.crash(c, o, t + 0.4);
  },
  /** Drumroll, ~2 s, building up. */
  drumroll(c: Ctx, o: AudioNode, t: number) {
    const n = 44;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      noise(c, o, { t: t + i * 0.045, dur: 0.05, f0: 1800, q: 0.8, peak: 0.08 + k * 0.3 });
    }
  },
  /** One gunshot: a hard crack, a low body and a short tail. */
  gunshot(c: Ctx, o: AudioNode, t: number) {
    noise(c, o, { t, dur: 0.05, type: 'highpass', f0: 1500, peak: 1, attack: 0.001 });
    noise(c, o, { t, dur: 0.28, type: 'lowpass', f0: 2400, f1: 300, peak: 0.75, attack: 0.002 });
    tone(c, o, { type: 'sine', f0: 140, f1: 40, t, dur: 0.22, peak: 0.9, attack: 0.002 });
  },
  /** Assault-rifle burst: six fast rounds. */
  burst(c: Ctx, o: AudioNode, t: number) {
    for (let i = 0; i < 6; i++) {
      const at = t + i * 0.075;
      noise(c, o, { t: at, dur: 0.04, type: 'highpass', f0: 1800, peak: 0.85, attack: 0.001 });
      noise(c, o, { t: at, dur: 0.12, type: 'lowpass', f0: 2000, f1: 350, peak: 0.6, attack: 0.002 });
      tone(c, o, { type: 'sine', f0: 120, f1: 45, t: at, dur: 0.1, peak: 0.7, attack: 0.002 });
    }
  },
  /** Gun being cocked: two metal clicks. */
  cock(c: Ctx, o: AudioNode, t: number) {
    noise(c, o, { t, dur: 0.03, f0: 3500, q: 4, peak: 0.6, attack: 0.001 });
    noise(c, o, { t: t + 0.11, dur: 0.035, f0: 2600, q: 4, peak: 0.7, attack: 0.001 });
  },
  /** Rocket launch: a thump and a rising hiss. */
  rocket(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'sine', f0: 110, f1: 50, t, dur: 0.2, peak: 0.8 });
    noise(c, o, { t, dur: 0.5, f0: 600, f1: 4000, q: 1.5, peak: 0.55, attack: 0.03 });
  },
  /** Big explosion: a deep boom and a long rumble. */
  explosion(c: Ctx, o: AudioNode, t: number) {
    noise(c, o, { t, dur: 0.12, type: 'highpass', f0: 800, peak: 0.9, attack: 0.002 });
    noise(c, o, { t, dur: 1.4, type: 'lowpass', f0: 1400, f1: 120, peak: 1, attack: 0.004 });
    tone(c, o, { type: 'sine', f0: 80, f1: 25, t, dur: 1.1, peak: 1, attack: 0.004 });
    tone(c, o, { type: 'triangle', f0: 55, f1: 30, t: t + 0.05, dur: 0.9, peak: 0.5 });
  },
  /** Bomb timer beep. */
  beep(c: Ctx, o: AudioNode, t: number) {
    tone(c, o, { type: 'square', f0: 1760, t, dur: 0.09, peak: 0.25, attack: 0.002 });
  },
} satisfies Record<string, (c: Ctx, o: AudioNode, t: number) => void>;

export type SfxName = keyof typeof SFX;

export function sfx(name: SfxName, delay = 0) {
  if (!on) return;
  const c = ensure();
  if (!c || !master || c.state !== 'running') return;
  SFX[name](c, master, c.currentTime + 0.01 + delay);
}

/** Pick an effect for a comic impact word (POW, SLAP, K.O., GULP…). */
export function sfxForWord(word: string | null | undefined) {
  const w = (word ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!w) return sfx('bonk');
  if (w.includes('BOOM') || w.includes('BLAM') && w.includes('KA')) return sfx('explosion');
  if (w.includes('BRR') || w.includes('RATATAT')) return sfx('burst');
  if (w.includes('PEW') || w.includes('BLAM') || w.includes('BANG')) return sfx('gunshot');
  if (w.startsWith('KO') || w.includes('KNOCK')) return sfx('ko');
  if (w.includes('SLAP') || w.includes('SMACK') || w.includes('WHAP')) return sfx('slap');
  if (w.includes('GULP') || w.includes('GLUG') || w.includes('CHUG') || w.includes('SIP')) return sfx('gulp');
  if (w.includes('BOING') || w.includes('SPRING') || w.includes('FLIP')) return sfx('boing');
  if (w.includes('POW') || w.includes('BAM') || w.includes('WHAM') || w.includes('PUNCH') || w.includes('CRACK') || w.includes('SNAP')) return sfx('punch');
  if (w.includes('WIN') || w.includes('CHAMP') || w.includes('YES') || w.includes('VICTORY')) return sfx('cheer');
  if (w.includes('OOF') || w.includes('OUCH') || w.includes('UGH')) return sfx('crowd');
  if (w.includes('ZOOM') || w.includes('WHOOSH') || w.includes('GO')) return sfx('whoosh');
  return sfx('bonk');
}

// ---------------------------------------------------------------------------
// Music: a tiny step sequencer with look-ahead scheduling
// ---------------------------------------------------------------------------

type Mood = 'lobby' | 'question' | 'recap';

const PATTERNS: Record<Mood, { bpm: number; root: number; bass: number[]; chords: number[][]; hats: boolean }> = {
  // Bouncy, major, mid tempo: waiting for everyone to join.
  lobby: { bpm: 112, root: 48, bass: [0, 0, 7, 7, 9, 9, 5, 7], chords: [[0, 4, 7], [0, 4, 7], [9, 12, 16], [5, 9, 12]], hats: true },
  // Faster and tenser while the clock runs.
  question: { bpm: 138, root: 45, bass: [0, 0, 0, 3, 5, 5, 7, 3], chords: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [7, 10, 14]], hats: true },
  // Cheeky slapstick shuffle under the recap scenes.
  recap: { bpm: 124, root: 50, bass: [0, 7, 0, 7, 5, 12, 5, 7], chords: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]], hats: false },
};

let mood: Mood | null = null;
let timer: number | null = null;
let step = 0;
let nextAt = 0;
let fade: GainNode | null = null;

function schedule() {
  if (!ctx || !musicBus || !mood || !fade) return;
  const p = PATTERNS[mood];
  const sixteenth = 60 / p.bpm / 4;
  while (nextAt < ctx.currentTime + 0.15) {
    const s = step % 32;
    const t = nextAt;
    // Kick on quarters, snare on 2 and 4.
    if (s % 4 === 0) tone(ctx, fade, { type: 'sine', f0: 140, f1: 45, t, dur: 0.18, peak: 0.7 });
    if (s % 8 === 4) noise(ctx, fade, { t, dur: 0.12, f0: 1800, q: 0.7, peak: 0.35 });
    if (p.hats && s % 2 === 1) noise(ctx, fade, { t, dur: 0.03, type: 'highpass', f0: 7000, peak: 0.12 });
    // Bass on eighths.
    if (s % 2 === 0) {
      const b = p.bass[(s / 2) % p.bass.length];
      tone(ctx, fade, { type: 'triangle', f0: NOTE(p.root - 12 + b), t, dur: sixteenth * 1.6, peak: 0.45 });
    }
    // Off-beat chord stabs.
    if (s % 4 === 2) {
      const chord = p.chords[Math.floor(s / 8) % p.chords.length];
      for (const n of chord) tone(ctx, fade, { type: 'square', f0: NOTE(p.root + 12 + n), t, dur: sixteenth * 0.9, peak: 0.05 });
    }
    nextAt += sixteenth;
    step++;
  }
}

export const music = {
  play(next: Mood) {
    if (mood === next && timer) return;
    music.stop(0.15);
    mood = next;
    if (on) music.resume();
  },
  /** Start (or restart) the current mood's loop if sound is on and the context is unlocked. */
  resume() {
    if (!mood || timer || !on) return;
    const c = ensure();
    if (!c || !musicBus || c.state !== 'running') return;
    fade = c.createGain();
    fade.gain.setValueAtTime(0.0001, c.currentTime);
    fade.gain.exponentialRampToValueAtTime(1, c.currentTime + 0.4);
    fade.connect(musicBus);
    step = 0;
    nextAt = c.currentTime + 0.05;
    schedule();
    timer = window.setInterval(schedule, 50);
  },
  /** Stop the loop but remember the mood (for mute). */
  silence(fadeOut = 0.3) {
    if (timer) window.clearInterval(timer);
    timer = null;
    if (fade && ctx) {
      const g = fade;
      g.gain.cancelScheduledValues(ctx.currentTime);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + fadeOut);
      window.setTimeout(() => g.disconnect(), fadeOut * 1000 + 200);
    }
    fade = null;
  },
  stop(fadeOut = 0.4) {
    music.silence(fadeOut);
    mood = null;
  },
  /** Stop only if `which` is still playing (so one screen can't kill another's music). */
  stopIf(which: Mood) {
    if (mood === which) music.stop();
  },
};

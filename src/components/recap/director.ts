// The recap animation engine. Scenes schedule Web Animations on rig parts, props and overlay
// elements at fixed scene times; the Director owns one virtual clock that drives every
// animation (paused, with currentTime set each frame). That gives us slow-mo (the clock runs
// slower for a stretch), instant skip-to-end and frame-exact seeking for previews.
//
// Every tween is written as explicit from -> to keyframes. The Director remembers each
// element's last scheduled transform, so scenes must schedule each element's tweens in
// time order (they always do: scenes are written top to bottom like a script).

export const EASE = {
  linear: 'linear',
  out: 'cubic-bezier(.2,.8,.2,1)',
  in: 'cubic-bezier(.6,0,.9,.35)',
  inOut: 'cubic-bezier(.65,0,.35,1)',
  /** Overshoot, for pops and landings. */
  back: 'cubic-bezier(.3,1.65,.5,1)',
  /** Big overshoot. */
  boing: 'cubic-bezier(.25,2.2,.5,1)',
  /** Wind-up: dips back before going. */
  anticipate: 'cubic-bezier(.55,-0.45,.6,1)',
} as const;

/** A 2D transform plus opacity. x/y in the element's px (rig units for parts, world px for actors). */
export interface Xf {
  x: number;
  y: number;
  r: number;
  sx: number;
  sy: number;
  o: number;
}

export const IDENTITY: Xf = { x: 0, y: 0, r: 0, sx: 1, sy: 1, o: 1 };

const xfCss = (t: Xf) => {
  const parts: string[] = [];
  if (t.x || t.y) parts.push(`translate(${t.x.toFixed(2)}px, ${t.y.toFixed(2)}px)`);
  if (t.r) parts.push(`rotate(${t.r.toFixed(2)}deg)`);
  if (t.sx !== 1 || t.sy !== 1) parts.push(`scale(${t.sx.toFixed(3)}, ${t.sy.toFixed(3)})`);
  return parts.length ? parts.join(' ') : 'none';
};

/** Normalised so every keyframe of one animation lists the same functions (smooth interpolation). */
const xfCssFull = (t: Xf) =>
  `translate(${t.x.toFixed(2)}px, ${t.y.toFixed(2)}px) rotate(${t.r.toFixed(2)}deg) scale(${t.sx.toFixed(3)}, ${t.sy.toFixed(3)})`;

interface Cue {
  at: number;
  fn: () => void;
  /** Effects (confetti, sounds) are skipped when jumping to the end. */
  effect: boolean;
  fired: boolean;
}

export class Director {
  private anims: Animation[] = [];
  private cues: Cue[] = [];
  private slows: { from: number; to: number; rate: number }[] = [];
  private states = new WeakMap<Element, Xf>();
  /** Virtual time the scene ends (max end of anything scheduled, or set explicitly). */
  end = 0;
  /** Current virtual time. */
  t = 0;
  disposed = false;

  /** The last scheduled state of an element (its starting state if nothing is scheduled yet). */
  state(el: Element, initial?: Partial<Xf>): Xf {
    let s = this.states.get(el);
    if (!s) {
      s = { ...IDENTITY, ...initial };
      this.states.set(el, s);
    }
    return s;
  }

  /** Set an element's base state without animating (before any tween is scheduled on it). */
  init(el: Element | null | undefined, xf: Partial<Xf>) {
    if (!el) return;
    this.states.set(el, { ...this.state(el), ...xf });
  }

  /** Raw Web Animation at a scene time. */
  raw(el: Element | null | undefined, keyframes: Keyframe[], at: number, duration: number, options: { easing?: string; iterations?: number; direction?: PlaybackDirection } = {}) {
    if (!el || this.disposed) return null;
    const iterations = options.iterations ?? 1;
    const a = el.animate(keyframes, {
      duration: Math.max(1, duration),
      delay: Math.max(0, at),
      easing: options.easing ?? 'linear',
      iterations,
      direction: options.direction,
      fill: 'forwards',
    });
    a.pause();
    a.currentTime = this.t;
    this.anims.push(a);
    this.end = Math.max(this.end, at + duration * (Number.isFinite(iterations) ? iterations : 1));
    return a;
  }

  /** Tween an element from its last state to `to`. */
  to(el: Element | null | undefined, to: Partial<Xf>, at: number, duration: number, easing: string = EASE.out) {
    if (!el) return;
    const from = this.state(el);
    const next = { ...from, ...to };
    this.states.set(el, next);
    const withOpacity = from.o !== 1 || next.o !== 1;
    const kf = (t: Xf): Keyframe => (withOpacity ? { transform: xfCssFull(t), opacity: t.o } : { transform: xfCssFull(t) });
    this.raw(el, [kf(from), kf(next)], at, duration, { easing });
  }

  /** Jump to a state (a 1 ms tween). */
  set(el: Element | null | undefined, to: Partial<Xf>, at: number) {
    this.to(el, to, at, 1, 'linear');
  }

  /**
   * Multi-step tween. Each frame is merged onto the previous one; `offsets` (0-1) default to
   * evenly spaced; `easing` applies to each segment.
   */
  keys(el: Element | null | undefined, frames: Partial<Xf>[], at: number, duration: number, opts: { easing?: string; offsets?: number[]; iterations?: number } = {}) {
    if (!el || !frames.length) return;
    const start = this.state(el);
    const seq: Xf[] = [start];
    for (const f of frames) seq.push({ ...seq[seq.length - 1], ...f });
    const withOpacity = seq.some(f => f.o !== 1);
    const easing = opts.easing ?? EASE.inOut;
    const kfs: Keyframe[] = seq.map((t, i) => ({
      transform: xfCssFull(t),
      ...(withOpacity ? { opacity: t.o } : {}),
      ...(opts.offsets && i > 0 && i < seq.length - 1 ? { offset: opts.offsets[i - 1] } : {}),
      easing,
    }));
    // A looping sequence ends where its last iteration ends: the last frame.
    this.states.set(el, seq[seq.length - 1]);
    this.raw(el, kfs, at, duration, { iterations: opts.iterations });
  }

  /** Loop frames (which should return to the start) `times` times. */
  loop(el: Element | null | undefined, frames: Partial<Xf>[], at: number, period: number, times: number, easing: string = EASE.inOut) {
    this.keys(el, frames, at, period, { easing, iterations: Math.max(1, times) });
  }

  /** Any other property (opacity, fill) tween with explicit keyframes; does not touch transform state. */
  prop(el: Element | null | undefined, keyframes: Keyframe[], at: number, duration: number, easing: string = EASE.out) {
    this.raw(el, keyframes, at, duration, { easing });
  }

  /** Call fn when the clock passes `at`. Effects are skipped on jump-to-end; state cues still run. */
  cue(at: number, fn: () => void, effect = false) {
    this.cues.push({ at, fn, effect, fired: false });
    this.cues.sort((a, b) => a.at - b.at);
    this.end = Math.max(this.end, at);
  }

  /** Slow motion between two scene times. */
  slowmo(from: number, to: number, rate: number) {
    this.slows.push({ from, to, rate });
  }

  rateAt(t: number) {
    for (const s of this.slows) if (t >= s.from && t < s.to) return s.rate;
    return 1;
  }

  /** Advance the clock by real milliseconds. Returns true when the scene has finished. */
  advance(realMs: number): boolean {
    // Step in small slices so slow-mo boundaries are respected.
    // Throttled tabs (background, low power) can deliver one frame a second: cap the jump at a
    // second rather than 100 ms, or the scene would crawl at a tenth of its speed there.
    let left = Math.min(Math.max(0, realMs), 1000);
    let t = this.t;
    while (left > 0) {
      const step = Math.min(left, 16);
      t += step * this.rateAt(t);
      left -= step;
    }
    this.seek(t);
    return this.t >= this.end;
  }

  /** Move the clock to t, firing cues on the way (effects only when `effects`). */
  seek(t: number, effects = true) {
    this.t = Math.max(0, Math.min(t, this.end));
    for (const a of this.anims) a.currentTime = this.t;
    for (const c of this.cues) {
      if (!c.fired && c.at <= this.t) {
        c.fired = true;
        if (effects || !c.effect) c.fn();
      }
    }
  }

  /** Jump to the last frame without effects. */
  finish() {
    this.seek(this.end, false);
  }

  dispose() {
    this.disposed = true;
    for (const a of this.anims) a.cancel();
    this.anims = [];
    this.cues = [];
  }
}

export { xfCss };
